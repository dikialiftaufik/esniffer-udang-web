"use client";

import { useI18n } from "../../../../client/i18n/I18nProvider";
import { formatDateTime, formatNumber } from "../../../../client/i18n/format";
import { Icon } from "../../../../components/shell/dashboard/icons";
import type { HistoryRow } from "../../client/history.ts";
import {
  PAGE_SIZES,
  SENSOR_COLUMNS,
  type SortField,
  type SortOrder,
} from "../../client/history-table";
import type { TimeWindow } from "../../client/ranges";
import { SENSOR_CARDS } from "../../client/sensor-cards";
import type { SeriesKey } from "../../client/series";
import { useHistoryTable } from "../../hooks/useHistoryTable";
import { BUTTON, BUTTON_ACTION, CONTROL_ICON, CONTROL_LABEL, SELECT } from "../../../../components/ui/controls";
import TablePager from "../../../../components/ui/TablePager";

/** Kolom Waktu tetap terlihat saat tabel digeser ke samping (ponsel). */
const STICKY = "sticky left-0 z-[1] bg-[var(--nav)] shadow-[1px_0_0_var(--bd)]";
const MESSAGE_BOX =
  "flex min-h-40 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-[var(--bd)] p-4 text-center text-sm text-[var(--mu)]";
export interface ReadingTableProps {
  /** Kosong = belum boleh mengambil data. */
  chamberId: string;
  /** Perangkat yang sama dengan kartu dan grafik. */
  deviceId: string | null;
  timeWindow: TimeWindow;
  /** Sensor terpilih; kolomnya disorot. */
  sensor: SeriesKey;
}

function ariaSort(active: boolean, order: SortOrder) {
  if (!active) return "none";
  return order === "asc" ? "ascending" : "descending";
}

/** Tabel data semua sensor (kolom sesuai urutan kartu): urut, paginasi, Refresh, dan unduh CSV. */
export default function ReadingTable({ chamberId, deviceId, timeWindow, sensor }: ReadingTableProps) {
  const { t, locale } = useI18n();
  const table = useHistoryTable({ chamberId, deviceId, window: timeWindow });
  const { rows, total, isLoading, error } = table;
  const known = total ?? 0;
  // Batas baris CSV diatur server: tidak ditebak di sini, 413 memberi pesannya.
  const csvDisabled = table.isExporting || isLoading || total === null || known === 0;
  const sensorName = (key: SeriesKey) => {
    const name = SENSOR_CARDS[key].name;
    return typeof name === "string" ? name : t(name.key);
  };

  const sortHeader = (field: SortField, label: string, selected: boolean, align: string) => {
    const active = table.sort === field;
    return (
      <th
        key={field}
        scope="col"
        aria-sort={ariaSort(active, table.order)}
        className={`whitespace-nowrap border-b border-[var(--bd)] p-0 ${align} ${selected ? "bg-[var(--t)]" : ""} ${field === "measuredAt" ? STICKY : ""}`}
      >
        <button
          type="button"
          onClick={() => table.setSort(field)}
          aria-label={t("table.sortBy", { column: label })}
          className={`inline-flex h-10 w-full cursor-pointer items-center gap-2 px-4 text-sm font-bold leading-5 hover:bg-[var(--hov)] ${align === "text-right" ? "justify-end" : ""} ${selected ? "text-[var(--tx2)]" : "text-[var(--mu)]"}`}
        >
          <span>{label}</span>
          <span aria-hidden="true" className="text-xs">
            {active ? (table.order === "asc" ? "▲" : "▼") : "↕"}
          </span>
        </button>
      </th>
    );
  };

  const cell = (row: HistoryRow, field: (typeof SENSOR_COLUMNS)[number], selected: boolean) => (
    <td
      key={field.field}
      className={`v2-mono whitespace-nowrap px-4 py-2 text-right leading-6 tabular-nums ${selected ? "bg-[var(--t)] font-semibold text-[var(--tx2)]" : "text-[var(--tx)]"}`}
    >
      {formatNumber(locale, row[field.field], SENSOR_CARDS[field.sensor].decimals)}
    </td>
  );

  let body;
  if (error && rows.length === 0)
    body = (
      <div role="alert" className={`${MESSAGE_BOX} text-[var(--danger)]`}>
        <Icon name="alert" size={28} />
        <span className="font-semibold">{t(error)}</span>
        <button type="button" onClick={table.refresh} className={BUTTON}>
          {t("nav.retry")}
        </button>
      </div>
    );
  else if (isLoading && (rows.length === 0 || total === 0))
    body = (
      <div role="status" className={MESSAGE_BOX}>
        {t("table.loading")}
      </div>
    );
  else if (total === 0)
    body = (
      <div role="status" className={MESSAGE_BOX}>
        <Icon name="info" size={28} />
        {t("table.empty")}
      </div>
    );
  else
    body = (
      <div
        role="region"
        aria-label={t("table.label")}
        tabIndex={0}
        aria-busy={isLoading}
        className={`overflow-x-auto rounded-xl border border-[var(--bd)] ${isLoading ? "opacity-60" : ""}`}
      >
        <table className="w-full min-w-[720px] border-collapse text-sm">
          <caption className="sr-only">{t("table.label")}</caption>
          <thead>
            <tr>
              {sortHeader("measuredAt", t("table.time"), false, "text-left")}
              {SENSOR_COLUMNS.map((c) =>
                sortHeader(c.sort, sensorName(c.sensor), c.sensor === sensor, "text-right"),
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-b border-[var(--bd)] last:border-b-0">
                <th scope="row" className={`v2-mono whitespace-nowrap px-4 py-2 text-left font-medium leading-6 text-[var(--tx)] ${STICKY}`}>
                  {row.measuredAt && Number.isFinite(Date.parse(row.measuredAt))
                    ? formatDateTime(locale, Date.parse(row.measuredAt))
                    : "—"}
                </th>
                {SENSOR_COLUMNS.map((c) => cell(row, c, c.sensor === sensor))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h3 className="m-0 text-base font-bold leading-6 text-[var(--tx)]">{t("table.title")}</h3>
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="reading-table-size" className={CONTROL_LABEL}>
            {t("table.perPage")}
          </label>
          <select
            id="reading-table-size"
            value={table.pageSize}
            onChange={(e) => table.setPageSize(Number(e.target.value))}
            className={SELECT}
          >
            {PAGE_SIZES.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
          <button type="button" onClick={table.refresh} disabled={isLoading} className={BUTTON}>
            <Icon name="refresh" size={CONTROL_ICON} />
            {t("table.refresh")}
          </button>
          <button type="button" onClick={() => void table.downloadCsv()} disabled={csvDisabled} className={`${BUTTON_ACTION} max-sm:w-full`}>
            <Icon name="download" size={CONTROL_ICON} />
            {table.isExporting
              ? t("table.csvPreparing")
              : t("table.downloadCsv", { count: formatNumber(locale, total, 0) })}
          </button>
        </div>
      </div>
      {table.aboveCount > 0 && (
        <p role="status" className="m-0 flex items-center gap-2 text-sm text-[var(--mu)]">
          <Icon name="info" size={16} className="shrink-0" />
          {t("table.newRows", { count: formatNumber(locale, table.aboveCount, 0) })}
        </p>
      )}
      {table.exportError && (
        <p role="alert" className="m-0 text-sm font-semibold text-[var(--danger)]">
          {t(table.exportError)}
        </p>
      )}
      {table.exportSaved && (
        <p role="status" className="m-0 text-sm font-semibold text-[var(--ontx)]">
          {t("table.csvSaved")}
        </p>
      )}
      {error && rows.length > 0 && (
        <p role="alert" className="m-0 text-sm font-semibold text-[var(--danger)]">
          {t(error)}
        </p>
      )}
      {body}
      {total !== null && total > 0 && (
        <TablePager
          page={table.page}
          pageSize={table.pageSize}
          total={total}
          shown={rows.length}
          onPage={table.setPage}
        />
      )}
    </div>
  );
}
