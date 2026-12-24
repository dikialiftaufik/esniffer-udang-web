"use client";

import type { BatchDetail, GroupItem } from "../../model/view-types.ts";
import GroupQualitySummary from "../quality/GroupQualitySummary.tsx";
import PrepColumn, { type PrepColumnProps } from "./PrepColumn";
import StageTable, { type StageTableProps } from "./StageTable";

type Props = Omit<PrepColumnProps, "group" | "sessions" | "batchId"> &
  Omit<StageTableProps, "group" | "sessions"> & {
    groups: GroupItem[];
    batch: BatchDetail;
    apiFetch: (url: string) => Promise<Response>;
    refreshKey: number;
    sessions: PrepColumnProps["sessions"] & StageTableProps["sessions"];
  };

/** Tab Suhu ruang / Suhu dingin: persiapan sesi di kiri, ringkasan dan tahap di kanan. */
export default function TestTab({ groups, apiFetch, refreshKey, ...props }: Props) {
  return (
    <>
      {groups.map((group) => (
        <div key={group.groupId} className="grid min-w-0 items-start gap-4 xl:grid-cols-[320px_minmax(0,1fr)]">
          <PrepColumn {...props} batchId={props.batch.batchId} group={group} />
          <div className="flex min-w-0 flex-col gap-3">
            <GroupQualitySummary flush apiFetch={apiFetch} groupId={group.groupId} refreshKey={refreshKey} />
            <StageTable {...props} group={group} />
          </div>
        </div>
      ))}
    </>
  );
}
