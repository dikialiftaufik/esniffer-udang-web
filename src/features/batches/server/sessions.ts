import {
  conflict,
  notFound,
  validationError,
} from "../../../server/http/errors.ts";
import {
  parseDecimalNumber,
  parseIsoDate,
  parsePositiveNumber,
} from "../../../server/http/validation.ts";
import { prisma } from "../../../server/db/client.ts";
import {
  buildSessionId,
  isNextTimepoint,
  parseTimepointCode,
  timepointToElapsedHours,
} from "../../../shared/dataset/dataset.ts";
import { backfillSessionReadings } from "./backfill.ts";
import { requireCompletedCalibration } from "./calibration.ts";
import { serializeSession } from "./dataset.ts";
import { lockBatchRow } from "./groups.ts";
import { assertTestingOpen } from "./ended.ts";
import { assertEndNotInFuture, assertSessionWindow, assertStageStart } from "./session-window.ts";
import { mean, parseShrimpTemps, toSessionRows } from "./shrimp-measurements.ts";

import type { Attribution } from "../../../server/auth/attribution.ts";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function createGroupSession(
  groupId: string,
  loadBody: () => Promise<Record<string, unknown> | null>,
  attribution: Attribution,
) {
  const group = await prisma.sampleGroup.findUnique({
    where: { groupId },
    include: { sessions: { select: { timepointCode: true } } },
  });
  if (!group) {
    throw notFound(`Group "${groupId}" not found`);
  }

  assertTestingOpen(group);

  const body = await loadBody();
  const timepointCode =
    typeof body?.timepointCode === "string" ? body.timepointCode : "";
  try {
    parseTimepointCode(timepointCode);
  } catch {
    throw validationError(
      'Field "timepointCode" harus berformat H<jam> atau D<hari> (misal H0, H12, H24, D1)',
    );
  }

  for (const existing of group.sessions) {
    if (!isNextTimepoint(existing.timepointCode, timepointCode)) {
      throw conflict(
        `Timepoint "${timepointCode}" harus setelah timepoint terakhir grup ini`,
      );
    }
  }

  const startedAtUtc =
    body?.startedAtUtc === undefined
      ? new Date()
      : parseIsoDate(body.startedAtUtc as string, "startedAtUtc", true)!;

  const assertDuration = (seconds: unknown): number => {
    if (
      typeof seconds !== "number" ||
      !Number.isInteger(seconds) ||
      seconds < 60 ||
      seconds > 7200
    ) {
      throw validationError(
        'Field "durationSeconds" harus antara 60 (1 menit) sampai 7200 (120 menit)',
      );
    }
    return seconds;
  };

  let durationSeconds: number = 900;
  if (body?.durationSeconds !== undefined && body?.durationSeconds !== null) {
    durationSeconds = assertDuration(body.durationSeconds);
  }

  let endedAtUtc: Date | null = null;
  if (body?.endedAtUtc !== undefined && body?.endedAtUtc !== null) {
    endedAtUtc = parseIsoDate(body.endedAtUtc as string, "endedAtUtc", true)!;
    if (endedAtUtc.getTime() <= startedAtUtc.getTime()) {
      throw validationError("Waktu selesai harus setelah waktu mulai tahap");
    }
    // Durasi hasil hitungan tunduk pada batas yang sama dengan isian langsung.
    durationSeconds = assertDuration(
      Math.round((endedAtUtc.getTime() - startedAtUtc.getTime()) / 1000),
    );
  }

  const isPast = Boolean(endedAtUtc && endedAtUtc.getTime() <= Date.now());
  const autoBackfill = Boolean(body?.autoBackfill || isPast);

  if (autoBackfill && !endedAtUtc) {
    endedAtUtc = new Date(startedAtUtc.getTime() + durationSeconds * 1000);
  }
  if (autoBackfill) assertEndNotInFuture(endedAtUtc!);

  let chamberId: string | null = null;
  if (body?.chamberId !== undefined && body?.chamberId !== null) {
    if (
      typeof body.chamberId !== "string" ||
      !UUID_REGEX.test(body.chamberId)
    ) {
      throw validationError('Field "chamberId" harus UUID valid');
    }
    const chamber = await prisma.chamber.findUnique({
      where: { id: body.chamberId },
    });
    if (!chamber) {
      throw notFound(`Chamber "${body.chamberId}" not found`);
    }
    chamberId = chamber.id;
  } else if (group.chamberId) {
    chamberId = group.chamberId;
  }

  // Revisi putaran 2 butir 1 (validasi server): grup dingin mode chamber
  // wajib menunjuk chamber sebelum sesi berjalan karena chamber menentukan
  // sumber data sensor. Grup plain_fridge dan grup ruang tidak kena aturan.
  if (!chamberId) {
    throw validationError("Pilih ruang deteksi sebelum mengambil data");
  }
  if (
    body?.autoBackfill &&
    group.coldStorageMode !== "PLAIN_FRIDGE" &&
    !chamberId
  ) {
    throw validationError(
      "Pengambilan rentang waktu membutuhkan pemilihan ruang deteksi",
    );
  }

  let deviceId: string | null = null;
  if (body?.deviceId !== undefined && body?.deviceId !== null) {
    if (typeof body.deviceId !== "string" || !UUID_REGEX.test(body.deviceId)) {
      throw validationError('Field "deviceId" harus UUID valid');
    }
    const device = await prisma.device.findUnique({
      where: { id: body.deviceId },
    });
    if (!device) {
      throw notFound(`Device "${body.deviceId}" not found`);
    }
    deviceId = device.id;
  } else if (chamberId) {
    const assignment = await prisma.deviceAssignment.findFirst({
      where: {
        chamberId,
        activeFrom: { lte: startedAtUtc },
        OR: [
          { activeUntil: null },
          {
            activeUntil: {
              gte:
                endedAtUtc ??
                new Date(startedAtUtc.getTime() + durationSeconds * 1000),
            },
          },
        ],
      },
      orderBy: { activeFrom: "desc" },
    });
    if (assignment) {
      deviceId = assignment.deviceId;
    }
  }

  // Data observasi tahap ini (modal pra-sesi): suhu udang, berat total
  // udang, dan foto (foto lewat route /photos dengan sessionId). Kolom
  // grup tidak ditimpa lagi — tiap tahap menyimpan pengukurannya sendiri.
  // Bila suhu per ekor dikirim, rata-ratanya dihitung server.
  const shrimpTemps =
    body?.shrimpTemps === undefined ? null : parseShrimpTemps(body.shrimpTemps, group.sampleShrimpCount);
  const shrimpTempC = shrimpTemps
    ? mean(shrimpTemps)!
    : parseDecimalNumber(body?.shrimpTempC, "shrimpTempC");
  const shrimpWeightG = parsePositiveNumber(
    body?.shrimpWeightG,
    "shrimpWeightG",
    2000,
  );

  if (!deviceId)
    throw validationError(
      "Ruang deteksi belum memiliki alat pada rentang waktu itu",
    );

  const suffix = group.storageCondition === "COLD" ? "SD" : "SR";
  const session = await prisma.$transaction(async (tx) => {
    await lockBatchRow(tx, group.batchId);
    // Dicek ulang di bawah kunci baris: "Akhiri pengujian" bisa datang bersamaan.
    const current = await tx.sampleGroup.findUniqueOrThrow({ where: { groupId: group.groupId } });
    assertTestingOpen(current);
    // Jumlah udang per sesi juga bisa diturunkan bersamaan.
    if (shrimpTemps) parseShrimpTemps(shrimpTemps, current.sampleShrimpCount);
    // Gerbang kalibrasi dua tahap: server yang memutuskan, bukan klaim
    // `warmupDone` dari klien. Satu kalibrasi hanya untuk satu sesi live, jadi
    // barisnya dibaca dan dihapus di bawah kunci batch yang sama; bila sesi
    // gagal dibuat, penghapusan ikut dibatalkan. Sesi rentang waktu bersifat
    // retrospektif dan tidak memakai kalibrasi.
    let calibration = null;
    if (!autoBackfill) {
      calibration = await requireCompletedCalibration(groupId, tx);
      await tx.groupCalibration.delete({ where: { groupId } });
    }
    await assertSessionWindow(tx, {
      chamberId: chamberId!,
      startedAtUtc,
      endedAtUtc:
        endedAtUtc ?? new Date(startedAtUtc.getTime() + durationSeconds * 1000),
    });
    const assignment = await tx.deviceAssignment.findFirst({
      where: {
        chamberId,
        deviceId,
        activeFrom: { lte: startedAtUtc },
        OR: [
          { activeUntil: null },
          {
            activeUntil: {
              gte:
                endedAtUtc ??
                new Date(startedAtUtc.getTime() + durationSeconds * 1000),
            },
          },
        ],
      },
    });
    if (!assignment)
      throw validationError(
        "Alat tidak terpasang di ruang deteksi selama rentang waktu itu",
      );
    const previous = await tx.measurementSession.findMany({
      where: { groupId },
      select: { timepointCode: true },
    });
    if (previous.some((s) => !isNextTimepoint(s.timepointCode, timepointCode)))
      throw conflict("Timepoint harus setelah tahap terakhir grup");
    await assertStageStart(tx, { groupId, timepointCode, startedAtUtc });
    const created = await tx.measurementSession.create({
      data: {
        sessionId: buildSessionId(group.batchId, timepointCode, suffix),
        groupId,
        batchId: group.batchId,
        chamberId,
        deviceId,
        timepointCode,
        elapsedHours: timepointToElapsedHours(timepointCode),
        startedAtUtc,
        endedAtUtc: autoBackfill ? endedAtUtc : null,
        durationSeconds,
        // Bukti prasyarat: kalibrasi yang dinyatakan selesai oleh server ikut
        // tercatat per sesi, jadi ekspor/audit bisa memeriksanya per tahap.
        warmupDone: Boolean(calibration),
        calibrationCompletedAtUtc: calibration?.completedAtUtc ?? null,
        calibrationVersion: calibration?.version ?? null,
        createdByOperator: attribution.operator,
        createdByDevice: attribution.deviceLabel,
        cleaningDone: body?.cleaningDone === true,
        status: "OPEN",
        shrimpTempC,
        shrimpWeightG,
      },
    });
    if (shrimpTemps)
      await tx.sessionShrimpMeasurement.createMany({ data: toSessionRows(created.sessionId, shrimpTemps) });
    return created;
  });

  if (autoBackfill) {
    const backfill = await backfillSessionReadings(session.id);
    const finalSession = await prisma.measurementSession.findUniqueOrThrow({
      where: { id: session.id },
    });
    return {
      data: serializeSession(finalSession),
      meta: {
        linkedReadings: backfill.linked,
        baselineReadings: backfill.baseline,
      },
    };
  }

  return { data: serializeSession(session), meta: undefined };
}
