import { resolveAttribution } from "../../../../server/auth/attribution.ts";
import { prisma } from "../../../../server/db/client.ts";
import { conflict, notFound, validationError } from "../../../../server/http/errors.ts";
import type { ServiceEnv } from "../../../../server/http/handler.ts";
import { jsonResponse } from "../../../../server/http/response.ts";
import { serializeGroup } from "../../server/dataset.ts";
import { lockEditableBatch } from "../../server/groups.ts";

const SCOPES = {
  room: ["ROOM_TEMP"],
  cold: ["COLD"],
  all: ["ROOM_TEMP", "COLD"],
} as const;

/**
 * Mengakhiri pengujian suhu ruang, suhu dingin, atau keduanya. Grup yang
 * diakhiri dianggap selesai walau belum mencapai target tahap, dan tidak bisa
 * ditambah tahap lagi.
 */
export async function endTesting({ request, context }: ServiceEnv<{ batchId: string }>): Promise<Response> {
  const { batchId } = await context.params;
  const attribution = resolveAttribution(request);
  const body = await request.json().catch(() => null);
  const scope = body?.scope as keyof typeof SCOPES;
  if (!Object.hasOwn(SCOPES, scope)) {
    throw validationError('Field "scope" harus "room", "cold", atau "all"');
  }

  const groups = await prisma.$transaction(async (tx) => {
    await lockEditableBatch(tx, batchId);
    const wanted = await tx.sampleGroup.findMany({
      where: { batchId, storageCondition: { in: [...SCOPES[scope]] } },
      include: { sessions: { where: { status: "OPEN" }, select: { id: true } } },
    });
    if (!wanted.length) throw notFound(`Grup pengujian batch "${batchId}" tidak ditemukan`);
    const pending = wanted.filter((g) => !g.endedAtUtc);
    if (!pending.length) throw conflict("Pengujian ini sudah diakhiri");
    if (pending.some((g) => g.sessions.length)) {
      throw conflict("Selesaikan tahap yang masih berjalan sebelum mengakhiri pengujian");
    }
    await tx.sampleGroup.updateMany({
      where: { id: { in: pending.map((g) => g.id) } },
      data: {
        endedAtUtc: new Date(),
        endedByOperator: attribution.operator,
        endedByDevice: attribution.deviceLabel,
      },
    });
    return tx.sampleGroup.findMany({ where: { batchId }, orderBy: { groupId: "asc" } });
  });

  return jsonResponse(groups.map(serializeGroup));
}
