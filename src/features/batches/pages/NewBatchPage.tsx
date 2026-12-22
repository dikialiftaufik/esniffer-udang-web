"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { errorText } from "../../../client/i18n/error-text.ts";
import { useI18n } from "../../../client/i18n/I18nProvider";
import { Icon } from "../../../components/shell/dashboard/icons";
import PageHeader from "../../../components/shell/dashboard/PageHeader";
import { CONTROL_ICON, LINK_BACK } from "../../../components/ui/controls";
import { useAuth } from "../../auth/client/AuthProvider";
import type { ApiFetch } from "../client/batch-draft.ts";
import ArrivalStage from "../components/wizard/ArrivalStage";
import DepartureStage from "../components/wizard/DepartureStage";
import DraftPanel, { DraftStatus } from "../components/wizard/DraftPanel";
import PurchaseStage from "../components/wizard/PurchaseStage";
import StageActions from "../components/wizard/StageActions";
import StageLegend from "../components/wizard/StageLegend";
import StageStepper, { STAGE_KEYS } from "../components/wizard/StageStepper";
import TestingStages from "../components/wizard/TestingStages";
import { CARD, ERROR, NOTE } from "../components/wizard/styles.ts";
import { PHOTO_KEYS, useBatchWizard } from "../hooks/useBatchWizard.ts";
import { useWizardTesting } from "../hooks/useWizardTesting.ts";
import { formStageStatus, testStageStatus } from "../model/wizard-view.ts";
import { stepOfField } from "../model/batch-wizard.ts";

const STAGES = [DepartureStage, PurchaseStage, ArrivalStage];
const FORM_ID = "wizard-form";

export default function NewBatchPage() {
  const router = useRouter();
  const { t } = useI18n();
  const { user, isLoading, apiFetch } = useAuth();
  useEffect(() => {
    if (!isLoading && !user) router.replace("/login");
  }, [isLoading, router, user]);
  if (!user) return <p role="status" className={NOTE}>{t("batchList.loading")}</p>;
  if (user.role !== "ADMIN") return <p role="alert" className={NOTE}>{t("wizard.adminOnly")}</p>;
  return <BatchWizard apiFetch={apiFetch} />;
}

function BatchWizard({ apiFetch }: { apiFetch: ApiFetch }) {
  const router = useRouter();
  const { t, locale } = useI18n();
  const { user } = useAuth();
  const resume = useSearchParams().get("batch");
  const wizard = useBatchWizard(
    apiFetch,
    (batchId) => router.replace(`/batches/new?batch=${encodeURIComponent(batchId)}`),
    resume,
  );
  const { step, errors, createdBatchId, submitting } = wizard;
  const saved = step >= 3;
  const testing = useWizardTesting(apiFetch, user, saved ? createdBatchId : null);
  const failed = Object.keys(errors).map(stepOfField);
  const statuses = STAGE_KEYS.map((_, i) =>
    i < 3
      ? formStageStatus({
          touched: false,
          errors: failed.filter((s) => s === i).length,
          current: step === i,
          passed: i < step,
        })
      : testStageStatus(testing.groupFor(i === 3 ? "room_temp" : "cold")?.sessions ?? [], step === i),
  );
  const Stage = STAGES[Math.min(step, 2)];

  return (
    <div className="flex flex-col gap-3">
      <PageHeader
        title={t("wizard.title")}
        subtitle={
          createdBatchId ? (
            `${createdBatchId} · ${t("wizard.subtitle")}`
          ) : (
            <>
              {t("wizard.subtitle")} <DraftStatus draft={wizard.draft} />
            </>
          )
        }
        back={
          <Link href="/batches" className={LINK_BACK}>
            <Icon name="arrowLeft" size={CONTROL_ICON} />
            {t("wizard.allGroups")}
          </Link>
        }
      />
      {!createdBatchId && <DraftPanel draft={wizard.draft} />}
      <StageStepper
        statuses={statuses}
        current={step}
        locked={(i) => submitting || (saved ? i < 3 : Boolean(createdBatchId) || i > 2)}
        onSelect={saved ? wizard.setStep : wizard.goTo}
      />
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_336px]">
        {saved && createdBatchId ? (
          <TestingStages batchId={createdBatchId} step={step} testing={testing} onStep={wizard.setStep} />
        ) : (
          <>
            <div className="flex min-w-0 flex-col gap-3">
              {wizard.error && <p role="alert" className={ERROR}>{errorText(locale, wizard.error)}</p>}
              {createdBatchId && (
                <p role="status" className={NOTE}>
                  {t("wizard.savedRetry", { id: createdBatchId })}{" "}
                  <Link href={`/batches/${encodeURIComponent(createdBatchId)}`} className="font-semibold underline">
                    {t("wizard.openDetail")}
                  </Link>
                </p>
              )}
              <form
                id={FORM_ID}
                noValidate
                onSubmit={(e) => {
                  e.preventDefault();
                  void wizard.submitStage();
                }}
              >
                <fieldset disabled={submitting || Boolean(createdBatchId)} className={`${CARD} m-0 min-w-0`}>
                  <legend className="sr-only">{t(STAGE_KEYS[step])}</legend>
                  <Stage
                    values={wizard.values}
                    errors={errors}
                    change={wizard.change}
                    setCount={wizard.setCount}
                    setRow={wizard.setRow}
                    mode="create"
                    photos={wizard.photos(PHOTO_KEYS[step])}
                  />
                </fieldset>
              </form>
            </div>
            <aside className="flex flex-col gap-4">
              <StageActions
                primaryLabel={t("wizard.next")}
                formId={FORM_ID}
                busy={submitting}
                hint={t("wizard.remaining", { count: 5 - step })}
                onBack={step > 0 && !createdBatchId ? () => wizard.goTo(step - 1) : undefined}
              />
              <StageLegend />
            </aside>
          </>
        )}
      </div>
    </div>
  );
}
