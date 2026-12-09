"use client";

import { useI18n } from "../../../../client/i18n/I18nProvider";
import { formatDateTime, formatNumber } from "../../../../client/i18n/format";
import type { MessageKey } from "../../../../client/i18n/translate.ts";
import { Icon } from "../../../../components/shell/dashboard/icons";
import type { HistoryRow } from "../../client/history.ts";
import {
  CSV_MAX_ROWS,
  PAGE_SIZES,
  SENSOR_COLUMNS,
  type SortField,
  type SortOrder,
} from "../../client/history-table";
import type { TimeWindow } from "../../client/ranges";
import { SENSOR_CARDS } from "../../client/sensor-cards";
import type { SeriesKey } from "../../client/series";
import { useHistoryTable } from "../../hooks/useHistoryTable";
import TablePager from "./TablePager";

const BUTTON =
  "inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[10px] border border-[var(--mu)] bg-[var(--nav)] px-3.5 text-sm font-semibold text-[var(--tx)] hover:bg-[var(--hov)] disabled:cursor-not-allowed disabled:opacity-50";
const PRIMARY =
  "inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[10px] border border-[var(--navontx)] bg-[var(--navon)] px-3.5 text-sm font-semibold text-[var(--navontx)] hover:bg-[var(--hov)] disabled:cursor-not-allowed disabled:opacity-50";
const MESSAGE_BOX =
  "flex min-h-40 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-[var(--bd)] p-4 text-center text-sm text-[var(--mu)]";
const QUALITY: Record<string, { key: MessageKey; tone: string }> = {
  SYNCED: { key: "table.qualitySynced", tone: "bg-[var(--onbg)] text-[var(--ontx)]" },
  RECONSTRUCTED: { key: "table.qualityReconstructed", tone: "bg-[var(--wbg)] text-[var(--wtx)]" },
  UNKNOWN: { key: "table.qualityUnknown", tone: "bg-[var(--st)] text-[var(--mu)]" },
};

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

/** Tabel data semua sensor: urut, paginasi, Refresh, dan unduh CSV. */
export default function ReadingTable({ chamberId, deviceId, timeWindow, sensor }: ReadingTableProps) {
  const { t, locale } = useI18n();
  const table = useHistoryTable({ chamberId, deviceId, window: timeWindow });
  const { rows, total, isLoading, error } = table;
  const known = total ?? 0;
  const tooLarge = known > CSV_MAX_ROWS;
  const csvDisabled = table.isExporting || isLoading || total === null || known === 0 || tooLarge;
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
        className={`whitespace-nowrap border-b border-[var(--bd)] p-0 ${align} ${selected ? "bg-[var(--t)]" : ""}`}
      >
        <button
          type="button"
          onClick={() => table.setSort(field)}
          aria-label={t("table.sortBy", { column: label })}
          className={`inline-flex min-h-11 w-full cursor-pointer items-center gap-1.5 px-3 text-[13px] font-bold hover:bg-[var(--hov)] ${align === "text-right" ? "justify-end" : ""} ${selected ? "text-[var(--tx2)]" : "text-[var(--mu)]"}`}
        >
          <span>{label}</span>
          <span aria-hidden="true" className="text-[10px]">
            {active ? (table.order === "asc" ? "▲" : "▼") : "↕"}
          </span>
        </button>
      </th>
    );
  };

  const cell = (row: HistoryRow, field: (typeof SENSOR_COLUMNS)[number], selected: boolean) => (
    <td
      key={field.field}
      className={`v2-mono whitespace-nowrap px-3 py-2.5 text-right tabular-nums ${selected ? "bg-[var(--t)] font-semibold text-[var(--tx2)]" : "text-[var(--tx)]"}`}
    >
      {formatNumber(locale, row[field.field], SENSOR_CARDS[field.sensor].decimals)}
    </td>
  );

  const quality = (row: HistoryRow) => {
    const meta = QUALITY[row.measurementTimeQuality] ?? QUALITY.UNKNOWN;
    const badge = `inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${meta.tone}`;
    if (row.measurementTimeQuality === "UNKNOWN" && deviceId)
      return (
        <a
          href={`/api/v1/devices/${encodeURIComponent(deviceId)}/readings?timeQuality=UNKNOWN`}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={t("table.auditUnknown")}
          className={`${badge} underline`}
        >
          {t(meta.key)}
        </a>
      );
    return <span className={badge}>{t(meta.key)}</span>;
  };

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
              <th
                scope="col"
                className="whitespace-nowrap border-b border-[var(--bd)] px-3 text-right text-[13px] font-bold text-[var(--mu)]"
              >
                {t("table.quality")}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-b border-[var(--bd)] last:border-b-0">
                <th scope="row" className="v2-mono whitespace-nowrap px-3 py-2.5 text-left font-medium text-[var(--tx)]">
                  {row.measuredAt && Number.isFinite(Date.parse(row.measuredAt))
                    ? formatDateTime(locale, Date.parse(row.measuredAt))
                    : "—"}
                </th>
                {SENSOR_COLUMNS.map((c) => cell(row, c, c.sensor === sensor))}
                <td className="whitespace-nowrap px-3 py-2.5 text-right">{quality(row)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="m-0 text-base font-bold text-[var(--tx)]">{t("table.title")}</h3>
        <div className="flex flex-wrap items-center gap-2.5">
          <label htmlFor="reading-table-size" className="text-[13px] font-semibold text-[var(--mu)]">
            {t("table.perPage")}
          </label>
          <select
            id="reading-table-size"
            value={table.pageSize}
            onChange={(e) => table.setPageSize(Number(e.target.value))}
            className="min-h-11 rounded-[10px] border border-[var(--mu)] bg-[var(--inp)] px-3 text-sm font-medium text-[var(--tx)]"
          >
            {PAGE_SIZES.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
          <button type="button" onClick={table.refresh} disabled={isLoading} className={BUTTON}>
            <Icon name="refresh" size={16} />
            {t("table.refresh")}
          </button>
          <button type="button" onClick={() => void table.downloadCsv()} disabled={csvDisabled} className={PRIMARY}>
            <Icon name="download" size={16} />
            {table.isExporting
              ? t("table.csvPreparing")
              : t("table.downloadCsv", { count: formatNumber(locale, total, 0) })}
          </button>
        </div>
      </div>
      {table.aboveCount > 0 && (
        <p role="status" className="m-0 flex items-center gap-2 text-[13px] text-[var(--mu)]">
          <Icon name="info" size={16} className="shrink-0" />
          {t("table.newRows", { count: formatNumber(locale, table.aboveCount, 0) })}
        </p>
      )}
      {tooLarge && (
        <p role="status" className="m-0 text-[13px] font-semibold text-[var(--wtx)]">
          {t("table.csvTooLarge")}
        </p>
      )}
      {table.exportError && (
        <p role="alert" className="m-0 text-[13px] font-semibold text-[var(--danger)]">
          {t(table.exportError)}
        </p>
      )}
      {table.exportSaved && (
        <p role="status" className="m-0 text-[13px] font-semibold text-[var(--ontx)]">
          {t("table.csvSaved")}
        </p>
      )}
      {error && rows.length > 0 && (
        <p role="alert" className="m-0 text-[13px] font-semibold text-[var(--danger)]">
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
