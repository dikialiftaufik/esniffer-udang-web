"use client";

import { useGroupQuality } from "../../hooks/useGroupQuality.ts";
import DataQualityCard from "./DataQualityCard.tsx";

/** "Ringkasan semua tahap" satu kelompok: pemuatan per kelompok, satu hook per instance. */
export default function GroupQualitySummary({
  apiFetch,
  groupId,
  refreshKey,
  flush,
}: {
  apiFetch: (url: string) => Promise<Response>;
  groupId: string;
  refreshKey: unknown;
  flush?: boolean;
}) {
  const { quality, status, error, retry } = useGroupQuality(apiFetch, groupId, refreshKey);
  return (
    <DataQualityCard
      scope="group"
      flush={flush}
      quality={quality}
      status={status}
      error={error}
      onRetry={retry}
    />
  );
}
