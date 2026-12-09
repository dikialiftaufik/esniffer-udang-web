"use client";

import { useI18n } from "../../../../client/i18n/I18nProvider";
import { formatNumber } from "../../../../client/i18n/format";
import { Icon } from "../../../../components/shell/dashboard/icons";
import { pageCountOf, pageItems, rowRange } from "../../client/history-table";

const BUTTON =
  "inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-[10px] border border-[var(--bd)] bg-[var(--nav)] px-2 text-sm font-semibold text-[var(--tx)] hover:bg-[var(--hov)] disabled:cursor-not-allowed disabled:opacity-40";
const CURRENT =
  "inline-flex min-h-11 min-w-11 items-center justify-center rounded-[10px] border border-[var(--navontx)] bg-[var(--navon)] px-2 text-sm font-bold text-[var(--navontx)]";

interface TablePagerProps {
  page: number;
  pageSize: number;
  total: number;
  /** Jumlah baris di halaman ini. */
  shown: number;
  onPage: (page: number) => void;
}

/** "Menampilkan a–b dari n baris" dan paginasi « ‹ nomor › ». */
export default function TablePager({ page, pageSize, total, shown, onPage }: TablePagerProps) {
  const { t, locale } = useI18n();
  const count = pageCountOf(total, pageSize);
  const { from, to } = rowRange(page, pageSize, total, shown);
  const first = page <= 1;
  const last = page >= count;
  const num = (n: number) => formatNumber(locale, n, 0);

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3">
      <p aria-live="polite" className="m-0 text-[13px] text-[var(--mu)]">
        {t("table.showing", { from: num(from), to: num(to), total: num(total) })}
      </p>
      <nav aria-label={t("table.pagination")} className="flex flex-wrap items-center gap-1.5">
        <button type="button" className={BUTTON} disabled={first} aria-label={t("table.firstPage")} onClick={() => onPage(1)}>
          <Icon name="chevronLeft" size={18} />
          <Icon name="chevronLeft" size={18} className="-ml-3" />
        </button>
        <button type="button" className={BUTTON} disabled={first} aria-label={t("table.previousPage")} onClick={() => onPage(page - 1)}>
          <Icon name="chevronLeft" size={18} />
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
              className={item === page ? CURRENT : BUTTON}
              aria-label={t("table.page", { page: item })}
              aria-current={item === page ? "page" : undefined}
              onClick={() => onPage(item)}
            >
              {num(item)}
            </button>
          ),
        )}
        <button type="button" className={BUTTON} disabled={last} aria-label={t("table.nextPage")} onClick={() => onPage(page + 1)}>
          <Icon name="chevronRight" size={18} />
        </button>
        <button type="button" className={BUTTON} disabled={last} aria-label={t("table.lastPage")} onClick={() => onPage(count)}>
          <Icon name="chevronRight" size={18} />
          <Icon name="chevronRight" size={18} className="-ml-3" />
        </button>
      </nav>
    </div>
  );
}
