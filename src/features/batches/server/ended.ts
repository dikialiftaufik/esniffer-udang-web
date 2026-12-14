import { conflict } from "../../../server/http/errors.ts";

/** Grup yang pengujiannya sudah diakhiri tidak boleh mendapat tahap berjalan lagi. */
export function assertTestingOpen(group: {
  storageCondition: string;
  endedAtUtc: Date | null;
}): void {
  if (!group.endedAtUtc) return;
  const name = group.storageCondition === "COLD" ? "suhu dingin" : "suhu ruang";
  throw conflict(`Pengujian ${name} batch ini sudah diakhiri`);
}
