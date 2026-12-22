"use client";

import Link from "next/link";
import { useI18n } from "../../../../client/i18n/I18nProvider";
import { formatLongDate } from "../../../../client/i18n/format";
import type { MessageKey } from "../../../../client/i18n/translate";
import { Icon } from "../../../../components/shell/dashboard/icons";
import { BUTTON, BUTTON_PRIMARY, CONTROL_ICON } from "../../../../components/ui/controls";
import type { BatchListItem, ListSort } from "../../../../shared/dataset/batch-list.ts";
import { placeKey, type ListState } from "../../client/batch-list.ts";
import StageProgressCell from "./StageProgressCell";

const HEAD = "text-xs font-bold uppercase leading-4 tracking-wide text-[var(--mu)]";
const CELL = "px-4 py-2 align-middle";

const COLUMNS: { sort: ListSort; key: MessageKey }[] = [
  { sort: "location", key: "batchList.colLocation" },
  { sort: "procuredAt", key: "batchList.colDate" },
  { sort: "roomProgress", key: "batchList.colRoom" },
  { sort: "coldProgress", key: "batchList.colCold" },
  { sort: "status", key: "batchList.colStatus" },
];

interface BatchTableProps {
  items: BatchListItem[];
  state: ListState;
  isAdmin: boolean;
  onSort: (column: ListSort) => void;
}

export default function BatchTable({ items, state, isAdmin, onSort }: BatchTableProps) {
  const { t, locale } = useI18n();
  // Tanpa `sort` di URL, urutan bawaan server tampil sebagai "tanggal terbaru".
  const activeSort = state.sort ?? "procuredAt";
  const order = state.sort ? state.order : "desc";
  const offset = (state.page - 1) * state.pageSize;

  return (
    <div
      role="region"
      aria-label={t("batchList.tableLabel")}
      tabIndex={0}
      // `relative`: teks sr-only (absolute) ikut tergulung, tidak melebarkan halaman.
      className="relative overflow-x-auto rounded-2xl border border-[var(--bd)] bg-[var(--nav)]"
    >
      <table className="w-full min-w-[960px] border-collapse text-sm leading-5">
        <caption className="sr-only">{t("batchList.tableLabel")}</caption>
        <thead className="bg-[var(--st)]">
          <tr className="border-b border-[var(--bd)]">
            <th scope="col" className={`${CELL} ${HEAD} h-10 text-left`}>{t("batchList.colNo")}</th>
            {COLUMNS.map((column) => {
              const active = activeSort === column.sort;
              return (
                <th
                  key={column.sort}
                  scope="col"
                  aria-sort={active ? (order === "asc" ? "ascending" : "descending") : "none"}
                  className="p-0 text-left"
                >
                  <button
                    type="button"
                    onClick={() => onSort(column.sort)}
                    className={`${HEAD} inline-flex h-10 w-full cursor-pointer items-center gap-2 whitespace-nowrap px-4 hover:bg-[var(--hov)]`}
                  >
                    <span>{t(column.key)}</span>
                    <span aria-hidden="true">{active ? (order === "asc" ? "▲" : "▼") : "↕"}</span>
                  </button>
                </th>
              );
            })}
            <th scope="col" className={CELL}>
              <span className="sr-only">{t("batchList.colAction")}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((item, index) => {
            const active = item.status === "active";
            const resume = isAdmin && active;
            const place = placeKey(item.sourceType, item.marketSource);
            return (
              <tr key={item.batchId} className="h-14 border-b border-[var(--bd)] last:border-b-0">
                <td className={`${CELL} v2-mono text-[var(--mu)]`}>{offset + index + 1}</td>
                <th scope="row" className={`${CELL} text-left font-medium capitalize text-[var(--tx)]`}>
                  {place ? t(place, { name: item.marketSource }) : item.marketSource}
                </th>
                <td className={`${CELL} v2-mono whitespace-nowrap font-medium`}>
                  {formatLongDate(locale, Date.parse(item.procuredAtUtc))}
                </td>
                <td className={CELL}>
                  <StageProgressCell progress={item.room} label={t("batchList.colRoom")} />
                </td>
                <td className={CELL}>
                  <StageProgressCell progress={item.cold} label={t("batchList.colCold")} />
                </td>
                <td className={CELL}>
                  <span
                    className={`inline-flex h-8 items-center gap-2 whitespace-nowrap rounded-lg border px-3 ${
                      active
                        ? "border-[var(--actbd)] bg-[var(--actbg)] text-[var(--acttx)]"
                        : "border-[var(--onbd)] bg-[var(--onbg)] text-[var(--ontx)]"
                    }`}
                  >
                    <span aria-hidden="true" className="h-2 w-2 rounded-full bg-current" />
                    {t(active ? "batchList.active" : "batchList.done")}
                  </span>
                </td>
                <td className={`${CELL} whitespace-nowrap text-right`}>
                  {isAdmin && !active && (
                    <Link href={`/batches/${encodeURIComponent(item.batchId)}/edit`} className={`${BUTTON} mr-2`}>
                      {t("batchList.edit")}
                    </Link>
                  )}
                  <Link
                    href={`/batches/${encodeURIComponent(item.batchId)}`}
                    className={resume ? BUTTON_PRIMARY : BUTTON}
                  >
                    <Icon name={resume ? "play" : "eye"} size={CONTROL_ICON} />
                    {t(resume ? "batchList.continue" : "batchList.view")}
                  </Link>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
