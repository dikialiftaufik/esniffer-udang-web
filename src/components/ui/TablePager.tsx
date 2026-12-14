"use client";

import { useI18n } from "../../client/i18n/I18nProvider";
import { formatNumber } from "../../client/i18n/format";
import type { MessageKey } from "../../client/i18n/translate";
import { Icon } from "../shell/dashboard/icons";
import { pageCountOf, pageItems, rowRange } from "../../client/table-paging";
import { BUTTON, BUTTON_CURRENT, BUTTON_ICON, CONTROL_ICON } from "./controls";

interface TablePagerProps {
  page: number;
  pageSize: number;
  total: number;
  /** Jumlah baris di halaman ini. */
  shown: number;
  onPage: (page: number) => void;
  /** Kalimat ringkasan dengan `{from}`, `{to}`, `{total}`. */
  summaryKey?: MessageKey;
}

/** "Menampilkan a–b dari n baris" dan paginasi « ‹ nomor › ». */
export default function TablePager({
  page,
  pageSize,
  total,
  shown,
  onPage,
  summaryKey = "table.showing",
}: TablePagerProps) {
  const { t, locale } = useI18n();
  const count = pageCountOf(total, pageSize);
  const { from, to } = rowRange(page, pageSize, total, shown);
  const first = page <= 1;
  const last = page >= count;
  const num = (n: number) => formatNumber(locale, n, 0);

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
      <p aria-live="polite" className="m-0 text-sm leading-5 text-[var(--mu)]">
        {t(summaryKey, { from: num(from), to: num(to), total: num(total) })}
      </p>
      <nav aria-label={t("table.pagination")} className="flex flex-wrap items-center gap-2">
        <button type="button" className={BUTTON_ICON} disabled={first} aria-label={t("table.firstPage")} onClick={() => onPage(1)}>
          <Icon name="chevronLeft" size={CONTROL_ICON} />
          <Icon name="chevronLeft" size={CONTROL_ICON} className="-ml-2" />
        </button>
        <button type="button" className={BUTTON_ICON} disabled={first} aria-label={t("table.previousPage")} onClick={() => onPage(page - 1)}>
          <Icon name="chevronLeft" size={CONTROL_ICON} />
        </button>
        {pageItems(page, count).map((item, i) =>
          item === "gap" ? (
            <span key={`gap-${i}`} aria-hidden="true" className="px-1 text-[var(--mu)]">
              …
            </span>
          ) : (
            <button
              key={item}
              type="button"
              className={`${item === page ? BUTTON_CURRENT : BUTTON} min-w-10`}
              aria-label={t("table.page", { page: item })}
              aria-current={item === page ? "page" : undefined}
              onClick={() => onPage(item)}
            >
              {num(item)}
            </button>
          ),
        )}
        <button type="button" className={BUTTON_ICON} disabled={last} aria-label={t("table.nextPage")} onClick={() => onPage(page + 1)}>
          <Icon name="chevronRight" size={CONTROL_ICON} />
        </button>
        <button type="button" className={BUTTON_ICON} disabled={last} aria-label={t("table.lastPage")} onClick={() => onPage(count)}>
          <Icon name="chevronRight" size={CONTROL_ICON} />
          <Icon name="chevronRight" size={CONTROL_ICON} className="-ml-2" />
        </button>
      </nav>
    </div>
  );
}
