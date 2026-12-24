"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { errorText } from "../../../client/i18n/error-text.ts";
import { useI18n } from "../../../client/i18n/I18nProvider";
import { Icon } from "../../../components/shell/dashboard/icons";
import PageHeader from "../../../components/shell/dashboard/PageHeader";
import { BUTTON, BUTTON_ACTION, CONTROL_ICON, LINK_BACK } from "../../../components/ui/controls";
import ChoiceModal from "../../../components/ui/ChoiceModal";
import { useAuth } from "../../auth/client/AuthProvider";
import type { ApiFetch } from "../client/batch-draft.ts";
import LeaveGuard from "../components/detail/LeaveGuard";
import ArrivalStage from "../components/wizard/ArrivalStage";
import DepartureStage from "../components/wizard/DepartureStage";
import PurchaseStage from "../components/wizard/PurchaseStage";
import SessionObservationEditor from "../components/wizard/SessionObservationEditor";
import StageStepper, { STAGE_KEYS } from "../components/wizard/StageStepper";
import { CARD, ERROR, HINT, NOTE, PANEL, TITLE, WARNING } from "../components/wizard/styles.ts";
import { useBatchEdit } from "../hooks/useBatchEdit.ts";
import { stepOfField } from "../model/batch-wizard.ts";
import { formStageStatus, testStageStatus } from "../model/wizard-view.ts";
import SuccessCheck from "../../../components/ui/SuccessCheck";

const STAGES = [DepartureStage, PurchaseStage, ArrivalStage];
const FORM_ID = "edit-form";

export default function EditBatchPage() {
  const router = useRouter();
  const { t } = useI18n();
  const { batchId } = useParams<{ batchId: string }>();
  const { user, isLoading, apiFetch } = useAuth();
  useEffect(() => {
    if (!isLoading && !user) router.replace("/login");
  }, [isLoading, router, user]);
  if (!user) return <p role="status" className={NOTE}>{t("batchList.loading")}</p>;
  if (user.role !== "ADMIN") return <p role="alert" className={NOTE}>{t("wizard.edit.adminOnly")}</p>;
  return <BatchEditor batchId={batchId} apiFetch={apiFetch} />;
}

function BatchEditor({ batchId, apiFetch }: { batchId: string; apiFetch: ApiFetch }) {
  const { t, locale } = useI18n();
  const edit = useBatchEdit(apiFetch, batchId);
  const { batch, values, errors, status, step } = edit;
  // Sesi yang isiannya belum disimpan ikut dihitung saat memperingatkan.
  const [dirtySessions, setDirtySessions] = useState<string[]>([]);
  // Tahap tujuan yang menunggu konfirmasi karena isian tahap ini belum disimpan.
  const [nextStep, setNextStep] = useState<number | null>(null);
  const markSession = useCallback(
    (id: string, value: boolean) =>
      setDirtySessions((all) => (value ? [...all.filter((x) => x !== id), id] : all.filter((x) => x !== id))),
    [],
  );
  const dirty = edit.dirty || dirtySessions.length > 0;
  const detail = `/batches/${encodeURIComponent(batchId)}`;

  const group = (stage: number) =>
    batch?.sampleGroups.find((g) => g.storageCondition === (stage === 4 ? "cold" : "room_temp"));
  const failed = Object.keys(errors).map(stepOfField);
  const statuses = STAGE_KEYS.map((_, i) =>
    i < 3
      ? formStageStatus({ touched: false, errors: failed.filter((s) => s === i).length, current: step === i, passed: true })
      : testStageStatus(group(i)?.sessions ?? [], step === i),
  );
  const Stage = STAGES[Math.min(step, 2)];
  const testing = step >= 3 ? group(step) : undefined;

  return (
    <div className="flex flex-col gap-3">
      <LeaveGuard dirty={dirty} />
      <PageHeader
        back={
          <Link href={detail} className={LINK_BACK}>
            <Icon name="arrowLeft" size={CONTROL_ICON} />
            {t("wizard.edit.back")}
          </Link>
        }
        title={t("wizard.edit.title")}
        subtitle={batchId}
      />
      {!batch ? (
        <p role={edit.error ? "alert" : "status"} className={NOTE}>{edit.error ? errorText(locale, edit.error) : t("batchList.loading")}</p>
      ) : (
        <>
          <StageStepper statuses={statuses} current={step} locked={() => false} onSelect={(next) => {
              // Editor sesi dibongkar saat pindah tahap, jadi isiannya hilang.
              if (next !== step && dirtySessions.length) setNextStep(next);
              else edit.setStep(next);
            }} />
          <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_336px]">
            <div className="flex min-w-0 flex-col gap-3">
              {step < 3 ? (
                <form
                  id={FORM_ID}
                  noValidate
                  onSubmit={(e) => {
                    e.preventDefault();
                    void edit.save();
                  }}
                >
                  <fieldset disabled={status === "saving"} className={`${CARD} m-0 min-w-0`}>
                    <legend className="sr-only">{t(STAGE_KEYS[step])}</legend>
                    <Stage
                      values={values}
                      errors={errors}
                      change={edit.change}
                      setCount={edit.setCount}
                      setRow={edit.setRow}
                      mode="edit"
                    />
                    <p className={HINT}>{t("wizard.edit.photos")}</p>
                  </fieldset>
                </form>
              ) : (
                <div className={CARD}>
                  <h2 className={TITLE}>{t(STAGE_KEYS[step])}</h2>
                  {testing?.sessions.length ? (
                    testing.sessions.map((session) => (
                      <SessionObservationEditor
                        key={`${session.sessionId}-${edit.generation}`}
                        baseRevisionId={batch.revisionId ?? null}
                        onConflict={() => void edit.reload()}
                        session={session}
                        shrimpCount={testing.sampleShrimpCount}
                        apiFetch={apiFetch}
                        onSaved={edit.applySession}
                        onDirty={markSession}
                      />
                    ))
                  ) : (
                    <p className={HINT}>{t("wizard.edit.noSessions")}</p>
                  )}
                </div>
              )}
            </div>
            {step < 3 && (
              <aside className={PANEL}>
                <button type="submit" form={FORM_ID} disabled={status === "saving"} className={`${BUTTON_ACTION} w-full`}>
                  <Icon name="check" size={CONTROL_ICON} />
                  {status === "saving" ? t("wizard.saving") : t("wizard.edit.save")}
                </button>
                {status === "nothing" && <p role="status" className={HINT}>{t("wizard.edit.nothing")}</p>}
                {status === "saved" && (
                  <p role="status" className={`${HINT} flex items-center gap-2`}>
                    <SuccessCheck size="sm" />
                    {t("wizard.edit.saved")}
                  </p>
                )}
                {edit.error && <p role="alert" className={ERROR}>{errorText(locale, edit.error)}</p>}
                {status === "conflict" && (
                  <div className="flex flex-col gap-2">
                    <p className={WARNING}>{t("wizard.edit.conflict")}</p>
                    <button type="button" className={BUTTON} onClick={() => void edit.reload()}>
                      {t("wizard.draft.reload")}
                    </button>
                  </div>
                )}
              </aside>
            )}
          </div>
          {nextStep !== null && (
            <ChoiceModal
              title={t("wizard.edit.switchTitle")}
              message={t("wizard.edit.leave")}
              cancelLabel={t("detail.cancel")}
              confirmLabel={t("wizard.edit.switchGo")}
              confirmIcon="arrowRight"
              onCancel={() => setNextStep(null)}
              onConfirm={() => {
                edit.setStep(nextStep);
                setNextStep(null);
              }}
            />
          )}
          {status === "confirmShrink" && (
            <ChoiceModal
              title={t("wizard.edit.shrinkTitle")}
              message={t("wizard.edit.shrink", { from: batch.shrimpCount, to: values.shrimpCount })}
              cancelLabel={t("detail.cancel")}
              confirmLabel={t("wizard.edit.shrinkConfirm")}
              confirmIcon="check"
              onCancel={edit.cancelShrink}
              onConfirm={() => void edit.save(true)}
            />
          )}
        </>
      )}
    </div>
  );
}
