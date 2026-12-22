"use client";

import { useEffect, useState } from "react";
import { useI18n } from "../../../../client/i18n/I18nProvider";
import { useServerNow } from "../../../../client/useServerNow";
import { Icon } from "../../../../components/shell/dashboard/icons";
import { CONTROL_LABEL, SELECT } from "../../../../components/ui/controls";
import DateRangePicker from "../../../../components/ui/DateRangePicker";
import { LIST_PAGE_SIZES, MAX_SEARCH_LENGTH } from "../../../../shared/dataset/batch-list.ts";
import type { ListState } from "../../client/batch-list.ts";

const SEARCH_DELAY_MS = 300;

/** Pencarian lokasi, filter tanggal pembelian, dan jumlah baris per halaman. */
export default function ListToolbar({
  state,
  onSet,
}: {
  state: ListState;
  onSet: (patch: Partial<ListState>) => void;
}) {
  const { t } = useI18n();
  const nowMs = useServerNow(60_000);
  const [text, setText] = useState(state.q);
  // URL berubah dari luar (Back, reset filter) → isi kolom mengikuti. Gema dari
  // kata yang kita kirim sendiri diabaikan: pengguna mungkin sudah mengetik lagi
  // sebelum URL selesai diperbarui.
  const [sentQ, setSentQ] = useState(state.q);
  const [shownQ, setShownQ] = useState(state.q);
  if (shownQ !== state.q) {
    setShownQ(state.q);
    if (state.q !== sentQ) {
      setSentQ(state.q);
      setText(state.q);
    }
  }

  useEffect(() => {
    const q = text.trim();
    if (q === state.q) return;
    const timer = setTimeout(() => {
      setSentQ(q);
      onSet({ q });
    }, SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [text, state.q, onSet]);

  return (
    <div className="flex flex-col gap-4 md:flex-row md:flex-wrap md:items-end md:justify-between">
      <div className="flex flex-col gap-4 md:flex-row md:flex-wrap md:items-end">
        <label className="flex flex-col gap-2 text-sm font-semibold leading-5 text-[var(--tx)]">
          {t("batchList.searchLabel")}
          <span className="relative block">
            <span aria-hidden="true" className="pointer-events-none absolute left-3 top-3 text-[var(--mu)]">
              <Icon name="search" size={16} />
            </span>
            <input
              type="search"
              value={text}
              maxLength={MAX_SEARCH_LENGTH}
              onChange={(e) => setText(e.target.value)}
              placeholder={t("batchList.searchPlaceholder")}
              className="box-border h-10 w-full rounded-lg border border-[var(--ctl)] bg-[var(--inp)] pl-10 pr-3 text-sm font-normal leading-5 text-[var(--tx)] md:w-80"
            />
          </span>
        </label>
        <div className="flex flex-col gap-2">
          <span className="text-sm font-semibold leading-5 text-[var(--tx)]">{t("picker.dateLabel")}</span>
          <DateRangePicker
            dateOnly
            from={state.from}
            to={state.to}
            nowMs={nowMs}
            onApply={(from, to) => onSet({ from, to })}
            onClear={() => onSet({ from: null, to: null })}
          />
        </div>
      </div>
      <label className={`${CONTROL_LABEL} flex items-center gap-2`}>
        {t("table.perPage")}
        <select
          value={state.pageSize}
          onChange={(e) => onSet({ pageSize: Number(e.target.value) })}
          className={SELECT}
        >
          {LIST_PAGE_SIZES.map((size) => (
            <option key={size} value={size}>
              {size}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
