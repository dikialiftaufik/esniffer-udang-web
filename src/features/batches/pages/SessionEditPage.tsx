"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { chamberDisplayName } from "../../../client/i18n/chamber-name.ts";
import { errorText } from "../../../client/i18n/error-text.ts";
import { useI18n } from "../../../client/i18n/I18nProvider";
import { Icon } from "../../../components/shell/dashboard/icons";
import PageHeader from "../../../components/shell/dashboard/PageHeader";
import { BUTTON, CONTROL_ICON, LINK_BACK } from "../../../components/ui/controls";
import { useAuth } from "../../auth/client/AuthProvider";
import type { ApiFetch } from "../client/batch-draft.ts";
import { peekResultFlash, setResultFlash } from "../client/result-flash.ts";
import StageEditForm from "../components/detail/StageEditForm";
import { ERROR, NOTE } from "../components/wizard/styles.ts";
import { useSessionEdit } from "../hooks/useSessionEdit.ts";
import { isFinished } from "../model/detail-view.ts";

export default function SessionEditPage() {
  const router = useRouter();
  const { t } = useI18n();
  const params = useParams();
  const batchId = decodeURIComponent(params.batchId as string);
  const sessionId = decodeURIComponent(params.sessionId as string);
  const { user, isLoading, apiFetch } = useAuth();
  useEffect(() => {
    if (!isLoading && !user) router.replace("/login");
  }, [isLoading, router, user]);
  if (!user) return <p role="status" className={NOTE}>{t("batchList.loading")}</p>;
  if (user.role !== "ADMIN") return <p role="alert" className={NOTE}>{t("capture.adminOnly")}</p>;
  return <Editor key={sessionId} batchId={batchId} sessionId={sessionId} apiFetch={apiFetch} />;
}

function Editor({ batchId, sessionId, apiFetch }: { batchId: string; sessionId: string; apiFetch: ApiFetch }) {
  const { t, locale } = useI18n();
  const edit = useSessionEdit(apiFetch, batchId);
  // Pesan dari Ambil data: sesi tersimpan tetapi fotonya gagal.
  const [flash] = useState(peekResultFlash);
  useEffect(() => setResultFlash(null), []);

  const batch = edit.data?.batch;
  const group = batch?.sampleGroups.find((g) => g.sessions.some((s) => s.sessionId === sessionId));
  const index = group?.sessions.findIndex((s) => s.sessionId === sessionId) ?? -1;
  const session = group?.sessions[index];
  const cold = group?.storageCondition === "cold";
  const tabName = t(cold ? "detail.tabs.cold" : "detail.tabs.room");
  const tabHref = `/batches/${encodeURIComponent(batchId)}${group ? `?tab=${cold ? "sd" : "sr"}` : ""}`;
  const back = (
    <Link href={tabHref} className={LINK_BACK}>
      <Icon name="arrowLeft" size={CONTROL_ICON} />
      {group ? t("detail.result.back", { tab: tabName }) : t("detail.result.backBatch")}
    </Link>
  );

  if (!edit.data || !batch || !group || !session) {
    return (
      <div className="flex flex-col gap-3">
        {back}
        {edit.error ? (
          <div role="alert" className={`${NOTE} flex flex-wrap items-center gap-2`}>
            <span className={ERROR}>{errorText(locale, edit.error)}</span>
            <button type="button" className={BUTTON} onClick={edit.refresh}>{t("nav.retry")}</button>
          </div>
        ) : (
          <p role="status" className={NOTE}>{t(edit.data ? "capture.stageNotFound" : "batchList.loading")}</p>
        )}
      </div>
    );
  }

  const stage = index + 1;
  const room = edit.data.chambers.find((c) => c.id === session.chamberId);
  const roomName = room ? chamberDisplayName(room.name || room.code, t) : (session.chamberId ?? "—");
  const finished = isFinished(session.status);
  const status = finished ? t("batchList.done") : t(`wizard.session.${session.status}`);

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <PageHeader
        back={back}
        title={t("capture.editTitle", { n: stage })}
        badge={
          <span
            className={`inline-flex h-8 items-center gap-2 whitespace-nowrap rounded-lg border px-3 text-sm font-semibold leading-5 ${
              finished
                ? "border-[var(--onbd)] bg-[var(--onbg)] text-[var(--ontx)]"
                : "border-[var(--wbd)] bg-[var(--wbg)] text-[var(--wtx)]"
            }`}
          >
            <span aria-hidden="true" className="h-2 w-2 rounded-full bg-current" />
            {status}
          </span>
        }
        subtitle={`${batchId} · ${tabName}`}
      />

      {flash && (
        <p role="alert" className={`${NOTE} ${ERROR}`}>
          {t("capture.photosFailed", { reason: errorText(locale, flash) })}
        </p>
      )}
      {edit.error && <p role="alert" className={ERROR}>{errorText(locale, edit.error)}</p>}

      {/* `generation` berganti hanya saat isian harus diganti data server. */}
      <StageEditForm
        key={edit.generation}
        batchId={batchId}
        session={session}
        stage={stage}
        groupId={group.groupId}
        storage={cold ? "cold" : "room_temp"}
        shrimpCount={group.sampleShrimpCount}
        procuredAtUtc={batch.procuredAtUtc}
        siblings={group.sessions.filter((s) => s.sessionId !== sessionId)}
        photos={batch.photos.filter((p) => p.sessionId === sessionId)}
        roomName={roomName}
        tabHref={tabHref}
        revisionId={edit.revisionId}
        apiFetch={apiFetch}
        onSaved={edit.saved}
        onReload={edit.reload}
        onChanged={edit.refresh}
      />
    </div>
  );
}
