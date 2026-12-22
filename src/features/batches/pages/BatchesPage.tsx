"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useI18n } from "../../../client/i18n/I18nProvider";
import { Icon } from "../../../components/shell/dashboard/icons";
import PageHeader from "../../../components/shell/dashboard/PageHeader";
import { BUTTON, BUTTON_ACTION, CONTROL_ICON, LINK_BACK } from "../../../components/ui/controls";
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
    // Lebar penuh seperti dashboard chamber (handbook/design-system.md §11.4.5).
    <div className="flex flex-col gap-3">
      <PageHeader
        title={t("batchList.title")}
        subtitle={t("batchList.subtitle")}
        back={
          // "/" meneruskan ke ruang deteksi aktif pertama, yaitu dashboard.
          <Link href="/" className={LINK_BACK}>
            <Icon name="arrowLeft" size={CONTROL_ICON} />
            {t("batchList.back")}
          </Link>
        }
        action={
          isAdmin && (
            <Link href="/batches/new" className={BUTTON_ACTION}>
              <Icon name="plus" size={CONTROL_ICON} />
              {t("batchList.new")}
            </Link>
          )
        }
      />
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
