"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useI18n } from "../../../client/i18n/I18nProvider";
import { Icon } from "../../../components/shell/dashboard/icons";
import { BUTTON, BUTTON_ACTION, CONTROL_ICON } from "../../../components/ui/controls";
import TablePager from "../../../components/ui/TablePager";
import { useAuth } from "../../auth/client/AuthProvider";
import { nextSort } from "../client/batch-list.ts";
import BatchTable from "../components/list/BatchTable";
import ListToolbar from "../components/list/ListToolbar";
import StatusTabs from "../components/list/StatusTabs";
import { useBatchList } from "../hooks/useBatchList.ts";

const MESSAGE_BOX =
  "flex min-h-40 flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-[var(--bd)] p-4 text-center text-sm text-[var(--mu)]";

export default function BatchesPage() {
  const { t } = useI18n();
  const router = useRouter();
  const { user, isLoading: authLoading } = useAuth();
  const { state, items, meta, isLoading, error, set, reload } = useBatchList();

  useEffect(() => {
    if (!authLoading && !user) router.replace("/login");
  }, [authLoading, user, router]);

  if (!user) {
    return (
      <p role="status" className={MESSAGE_BOX}>
        {t("batchList.loading")}
      </p>
    );
  }

  const isAdmin = user.role === "ADMIN";
  const filtered = Boolean(state.q || state.from || state.to || state.status !== "all");

  let body;
  if (error)
    body = (
      <div role="alert" className={`${MESSAGE_BOX} text-[var(--danger)]`}>
        <Icon name="alert" size={24} />
        <span className="font-semibold">{t(error)}</span>
        <button type="button" onClick={reload} className={BUTTON}>
          {t("nav.retry")}
        </button>
      </div>
    );
  else if (items.length === 0 && (isLoading || !meta))
    body = (
      <div role="status" className={MESSAGE_BOX}>
        {t("batchList.loading")}
      </div>
    );
  else if (items.length === 0)
    body = (
      <div role="status" className={MESSAGE_BOX}>
        <Icon name="info" size={24} />
        {t(filtered ? "batchList.noResults" : "batchList.empty")}
        {filtered && (
          <button
            type="button"
            onClick={() => set({ q: "", from: null, to: null, status: "all" })}
            className={BUTTON}
          >
            {t("batchList.reset")}
          </button>
        )}
      </div>
    );
  else
    body = (
      <div aria-busy={isLoading} className={isLoading ? "opacity-60" : undefined}>
        <BatchTable items={items} state={state} isAdmin={isAdmin} onSort={(column) => set(nextSort(state, column))} />
      </div>
    );

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="m-0 text-2xl font-bold leading-8 text-[var(--tx)]">{t("batchList.title")}</h1>
          <p className="m-0 text-sm leading-5 text-[var(--mu)]">{t("batchList.subtitle")}</p>
        </div>
        {isAdmin && (
          <Link href="/batches/new" className={`${BUTTON_ACTION} max-sm:w-full`}>
            <Icon name="plus" size={CONTROL_ICON} />
            {t("batchList.new")}
          </Link>
        )}
      </div>
      <StatusTabs status={state.status} counts={meta?.counts ?? null} onChange={(status) => set({ status })} />
      <ListToolbar state={state} onSet={set} />
      {body}
      {!error && meta && meta.total > 0 && items.length > 0 && (
        <TablePager
          page={meta.page}
          pageSize={meta.pageSize}
          total={meta.total}
          shown={items.length}
          onPage={(page) => set({ page })}
          summaryKey="batchList.showing"
        />
      )}
    </div>
  );
}
