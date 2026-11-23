import { loadBatchCalibrations } from "../../server/calibration.ts";
import { notFound } from "../../../../server/http/errors.ts";
import { prisma } from "../../../../server/db/client.ts";
import { logger } from "../../../../server/logging/logger.ts";
import { nowMs } from "../../../../server/runtime/clock.ts";
import { onWebShutdown } from "../../../../server/runtime/shutdown.ts";
import type { CalibrationWire } from "../../../../shared/calibration/calibration.ts";
import type { ServiceEnv } from "../../../../server/http/handler.ts";

const POLL_MS = 1000;

const HEARTBEAT_MS = 15_000;

interface CalibrationStreamPayload {
  serverTimeUtc: string;
  calibrations: Record<string, CalibrationWire | null>;
}

export async function streamBatchCalibration({ request, context, requestId }: ServiceEnv<{ batchId: string }>): Promise<Response> {
  const { batchId } = await context.params;

  const batch = await prisma.collectionBatch.findUnique({
    where: { batchId },
    select: { batchId: true },
  });
  if (!batch) {
    throw notFound(`Batch "${batchId}" not found`);
  }

  const encoder = new TextEncoder();
  const abortSignal = request.signal;
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let lastHeartbeat = Date.now();
  let stopStream = () => {};

  /** groupId batch + state kalibrasi terbaru, dalam bentuk wire. */
  const snapshot = async (): Promise<{
    payload: CalibrationStreamPayload;
    fingerprint: string;
  }> => {
    const [groups, calibrations] = await Promise.all([
      prisma.sampleGroup.findMany({
        where: { batchId },
        select: { groupId: true },
      }),
      loadBatchCalibrations(batchId),
    ]);
    const map: Record<string, CalibrationWire | null> = {};
    const parts: string[] = [];
    for (const group of groups) {
      const wire = calibrations.get(group.groupId) ?? null;
      map[group.groupId] = wire;
      parts.push(`${group.groupId}:${wire ? wire.version : "none"}`);
    }
    parts.sort();
    return {
      payload: {
        serverTimeUtc: new Date(nowMs()).toISOString(),
        calibrations: map,
      },
      fingerprint: parts.join("|"),
    };
  };

  const stream = new ReadableStream({
    start(controller) {
      let unsubscribeShutdown = () => {};
      // Next.js menunggu request aktif sebelum exit. Tutup SSE saat SIGTERM
      // agar deploy tidak menunggu batas stop_grace_period Docker.
      const stop = () => {
        if (stopped) return;
        stopped = true;
        if (timer) clearTimeout(timer);
        abortSignal.removeEventListener("abort", stop);
        unsubscribeShutdown();
        try {
          controller.close();
        } catch {
          /* Stream mungkin sudah dibatalkan klien. */
        }
      };
      stopStream = stop;
      abortSignal.addEventListener("abort", stop, { once: true });
      unsubscribeShutdown = onWebShutdown(stop);
      if (stopped || abortSignal.aborted) {
        stop();
        return;
      }

      let lastFingerprint: string | null = null;

      const poll = async () => {
        if (stopped || abortSignal.aborted) {
          stop();
          return;
        }
        try {
          const { payload, fingerprint } = await snapshot();
          if (stopped) return;
          // Snapshot pertama SELALU dikirim (walau batch belum punya grup):
          // klien membutuhkannya untuk tahu koneksi hidup dan jam server.
          if (lastFingerprint === null || fingerprint !== lastFingerprint) {
            const isFirst = lastFingerprint === null;
            lastFingerprint = fingerprint;
            controller.enqueue(
              encoder.encode(
                `event: ${isFirst ? "snapshot" : "state"}\ndata: ${JSON.stringify(payload)}\n\n`,
              ),
            );
          }
        } catch (err) {
          if (stopped) return;
          logger.error({
            service: "web",
            operation: "calibration_stream_poll",
            outcome: "error",
            correlation_id: requestId,
            message: err instanceof Error ? err.message : String(err),
          });
        }

        if (Date.now() - lastHeartbeat >= HEARTBEAT_MS) {
          lastHeartbeat = Date.now();
          try {
            controller.enqueue(encoder.encode(": ping\n\n"));
          } catch {}
        }

        if (!stopped && !abortSignal.aborted) {
          timer = setTimeout(() => void poll(), POLL_MS);
        } else {
          stop();
        }
      };

      void poll();
    },
    cancel() {
      stopStream();
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
      "x-request-id": requestId,
    },
  });
}
