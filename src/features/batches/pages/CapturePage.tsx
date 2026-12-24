"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { chamberDisplayName } from "../../../client/i18n/chamber-name.ts";
import { errorText } from "../../../client/i18n/error-text.ts";
import { useI18n } from "../../../client/i18n/I18nProvider";
import { Icon } from "../../../components/shell/dashboard/icons";
import PageHeader from "../../../components/shell/dashboard/PageHeader";
import { BUTTON, BUTTON_ACTION, CONTROL_ICON, LINK_BACK } from "../../../components/ui/controls";
import { formatWibClockRange } from "../../../shared/time/datetime.ts";
import { parseWibInput } from "../../../shared/time/wib-input.ts";
import { useAuth } from "../../auth/client/AuthProvider";
import type { ApiFetch } from "../client/batch-draft.ts";
import BatchPhotoPicker from "../components/BatchPhotoPicker";
import LeaveGuard from "../components/detail/LeaveGuard";
import CaptureSection from "../components/wizard/CaptureSection";
import MeasurementRows from "../components/wizard/MeasurementRows";
import { CARD, ERROR, HINT, LABEL, NOTE, PANEL, SUBTITLE } from "../components/wizard/styles.ts";
import { useStageCapture } from "../hooks/useStageCapture.ts";
import { overlappingStage } from "../model/detail-view.ts";

export default function CapturePage() {
  const router = useRouter();
  const { t } = useI18n();
  const batchId = decodeURIComponent(useParams().batchId as string);
  const query = useSearchParams();
  const kelompok = query.get("kelompok") === "sd" ? "sd" : "sr";
  const { user, isLoading, apiFetch } = useAuth();
  useEffect(() => {
    if (!isLoading && !user) router.replace("/login");
  }, [isLoading, router, user]);
  if (!user) return <p role="status" className={NOTE}>{t("batchList.loading")}</p>;
  if (user.role !== "ADMIN") return <p role="alert" className={NOTE}>{t("capture.adminOnly")}</p>;
  return (
    <Capture
      key={`${batchId}-${kelompok}`}
      batchId={batchId}
      kelompok={kelompok}
      mode={query.get("mode") === "time_range" ? "time_range" : "live"}
      apiFetch={apiFetch}
    />
  );
}

function Capture({
  batchId,
  kelompok,
  mode,
  apiFetch,
}: {
  batchId: string;
  kelompok: "sr" | "sd";
  mode: "live" | "time_range";
  apiFetch: ApiFetch;
}) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const { user } = useAuth();
  const capture = useStageCapture(apiFetch, user, batchId, kelompok, {
    mode,
    navigate: (url) => router.push(url),
  });
  const { group, form, stage, locked } = capture;
  const extraInput = useRef<HTMLInputElement>(null);
  const cold = kelompok === "sd";
  const tabName = t(cold ? "detail.tabs.cold" : "detail.tabs.room");
  const tabHref = `/batches/${encodeURIComponent(batchId)}?tab=${kelompok}`;
  const back = (
    <Link href={tabHref} className={LINK_BACK}>
      <Icon name="arrowLeft" size={CONTROL_ICON} />
      {t("detail.result.back", { tab: tabName })}
    </Link>
  );

  if (!group || !form || group.endedAtUtc) {
    return (
      <div className="flex flex-col gap-3">
        {back}
        {capture.loadError ? (
          <div role="alert" className={`${NOTE} flex flex-wrap items-center gap-2`}>
            <span className={ERROR}>{errorText(locale, capture.loadError)}</span>
            <button type="button" className={BUTTON} onClick={capture.reload}>{t("nav.retry")}</button>
          </div>
        ) : (
          <p role="status" className={NOTE}>
            {!capture.batch ? t("batchList.loading") : t(group ? "detail.group.ended" : "detail.tabs.noGroup")}
          </p>
        )}
      </div>
    );
  }

  const room = capture.chambers.find((c) => c.id === capture.chamberId);
  const roomName = room ? chamberDisplayName(room.name, t) : capture.chamberId ? t("detail.group.saved") : "—";
  const range = form.captureMode === "time_range";
  const from = range ? parseWibInput(form.startTimeWib).date : null;
  const minutes = Number(form.durationMinutes);
  const until = from && minutes > 0 ? new Date(from.getTime() + minutes * 60_000) : null;
  const conflict =
    from && until ? overlappingStage(capture.batch?.sampleGroups ?? [], capture.chamberId, from, until) : null;
  // Slot tetap: satu per udang dan satu berat; sisanya foto tambahan.
  const fixed = form.temps.length + 1;

  const summary = [
    [t("detail.result.group"), group.groupId],
    [t("detail.col.stage"), String(stage)],
    [t("wizard.capture.mode"), t(range ? "wizard.capture.range" : "wizard.capture.live")],
    [t("detail.result.chamber"), roomName],
    [t("detail.result.durationLabel"), minutes > 0 ? t("detail.test.minutes", { n: minutes }) : "—"],
    ...(range
      ? [[t("capture.range"), from && until ? `${formatWibClockRange(from.toISOString(), until.toISOString(), "…")} WIB` : "—"]]
      : []),
    [t("capture.sample"), t("detail.count", { count: group.sampleShrimpCount })],
  ];

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <LeaveGuard dirty={capture.dirty} />
      <PageHeader
        back={back}
        title={t("detail.test.capture", { n: stage })}
        // Rentang waktu tidak memakai kalibrasi, jadi statusnya hanya untuk rekam langsung.
        badge={!range && (
          <span
            className={`inline-flex h-8 items-center gap-2 whitespace-nowrap rounded-lg border px-3 text-sm font-semibold leading-5 ${
              capture.calibrated
                ? "border-[var(--onbd)] bg-[var(--onbg)] text-[var(--ontx)]"
                : "border-[var(--wbd)] bg-[var(--wbg)] text-[var(--wtx)]"
            }`}
          >
            <Icon name={capture.calibrated ? "check" : "lock"} size={CONTROL_ICON} />
            {t(capture.calibrated ? "capture.calibrated" : "capture.uncalibrated")}
          </span>
        )}
        subtitle={`${batchId} · ${tabName}`}
      />

      {capture.error && <p role="alert" className={ERROR}>{errorText(locale, capture.error)}</p>}
      {locked && (
        <p role="status" className={`${NOTE} flex items-center gap-2`}>
          <Icon name="lock" size={CONTROL_ICON} />
          {t(capture.running ? "capture.running" : "capture.locked")}
        </p>
      )}

      {/* Ruang deteksi dipilih di Persiapan sesi; tanpa itu sesi tidak bisa disimpan. */}
      {!capture.chamberId && (
        <p role="alert" className={`${NOTE} flex flex-wrap items-center gap-2`}>
          <Icon name="info" size={CONTROL_ICON} />
          {t("capture.noRoom")}
          <Link href={tabHref} className={LINK_BACK}>{t("capture.chooseRoom")}</Link>
        </p>
      )}

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_336px]">
        <fieldset disabled={capture.saving || capture.saved} className="m-0 flex min-w-0 flex-col gap-3 border-0 p-0">
          <CaptureSection
            tabbed
            form={form}
            locked={locked}
            dataCheck={capture.dataCheck}
            conflict={conflict ? t("capture.used", { stage: conflict.stage, group: conflict.groupId }) : undefined}
            onChange={(patch) => capture.change(() => patch)}
            onCheck={() => void capture.check()}
          />
          <fieldset disabled={locked} className={`${CARD} m-0 min-w-0`}>
            <legend className="sr-only">{t("wizard.measure.title")}</legend>
            <MeasurementRows form={form} cold={cold} onChange={capture.change} />
            <div className="flex flex-col gap-3 border-t border-[var(--bd)] pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className={SUBTITLE}>{t("capture.extraPhotos")}</h3>
                <button type="button" onClick={() => extraInput.current?.click()} className={BUTTON}>
                  <Icon name="upload" size={CONTROL_ICON} />
                  {t("wizard.photo.add")}
                </button>
              </div>
              <BatchPhotoPicker
                inputRef={extraInput}
                prefix="capture-extra"
                title={t("capture.extraPhotos")}
                hint={t("wizard.photo.format")}
                onChange={({ files, captions }) =>
                  capture.change((f) => ({
                    slots: [
                      ...f.slots.slice(0, fixed),
                      ...files.map((file, i) => ({ file, caption: captions[i] ?? "", preview: "" })),
                    ],
                  }))
                }
              />
            </div>
          </fieldset>
        </fieldset>

        <aside className={PANEL}>
          <h2 className={SUBTITLE}>{t("capture.summary")}</h2>
          <dl className="m-0 flex flex-col gap-2">
            {summary.map(([label, value]) => (
              <div key={label} className="flex items-start justify-between gap-4">
                <dt className={HINT}>{label}</dt>
                <dd className={`${LABEL} m-0 min-w-0 break-words text-right`}>{value}</dd>
              </div>
            ))}
          </dl>
          {capture.formError && <p role="alert" className={ERROR}>{errorText(locale, capture.formError)}</p>}
          <button
            type="button"
            className={`${BUTTON_ACTION} w-full`}
            disabled={locked || capture.saving || capture.saved}
            onClick={() => void capture.submit()}
          >
            <Icon name={range ? "clock" : "play"} size={CONTROL_ICON} />
            {t(capture.saving ? "wizard.saving" : "capture.submit")}
          </button>
          <Link href={tabHref} className={`${BUTTON} w-full`}>{t("detail.cancel")}</Link>
          <p className={HINT}>{t("capture.required", { count: group.sampleShrimpCount })}</p>
        </aside>
      </div>
    </div>
  );
}
