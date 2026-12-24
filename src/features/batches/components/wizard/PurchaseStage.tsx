"use client";

import { useI18n } from "../../../../client/i18n/I18nProvider";
import { coolerTempWarning, shrimpCountWarning, shrimpRowCount } from "../../model/batch-wizard.ts";
import BatchPhotoPicker from "../BatchPhotoPicker";
import ShrimpMeasurementFields from "../ShrimpMeasurementFields";
import WizardField, { type StageProps } from "./WizardField.tsx";
import { GRID, HINT, LABEL, TITLE } from "./styles.ts";

export default function PurchaseStage({ values, errors, change, setCount, setRow, photos }: StageProps) {
  const { t } = useI18n();
  const count = shrimpRowCount(values.shrimpCount);
  const field = (key: "procuredAt" | "totalWeightG" | "coolerMarket") => ({
    id: key,
    value: values[key],
    error: errors[key],
    onChange: (value: string) => change({ [key]: value }),
  });
  return (
    <>
      <div className="flex flex-col gap-1">
        <h2 className={TITLE}>{t("wizard.stage.purchase")}</h2>
        <p className={HINT}>{t("wizard.purchase.desc")}</p>
      </div>
      <div className={GRID}>
        <WizardField {...field("procuredAt")} type="datetime-local" label={t("wizard.field.procuredAt")} />
        <WizardField
          id="shrimpType"
          value={values.shrimpType}
          error={errors.shrimpType}
          onChange={(shrimpType) => change({ shrimpType })}
          label={t("wizard.field.shrimpType")}
          options={[
            ["", t("wizard.choose")],
            ["vaname", "Vaname"],
            ["windu", "Windu"],
          ]}
        />
        <WizardField
          id="shrimpCount"
          type="number"
          value={values.shrimpCount}
          error={errors.shrimpCount}
          onChange={setCount}
          example="10"
          label={t("wizard.field.shrimpCount")}
          warning={shrimpCountWarning(values.shrimpCount) ? t("wizard.warn.count") : null}
        />
        <WizardField {...field("totalWeightG")} type="number" example="478.5" label={t("wizard.field.totalWeight")} />
        <fieldset id="initialCondition" tabIndex={-1} className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
          <legend className={`${LABEL} mb-2 p-0`}>{t("wizard.field.condition")}</legend>
          <div className="flex flex-wrap gap-2">
            {(["dead", "alive"] as const).map((value) => (
              <label
                key={value}
                className="box-border inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-[var(--ctl)] bg-[var(--inp)] px-3 text-sm font-semibold leading-5 text-[var(--tx)] has-checked:border-[var(--navontx)] has-checked:bg-[var(--navon)]"
              >
                <input
                  type="radio"
                  name="initialCondition"
                  value={value}
                  checked={values.initialCondition === value}
                  onChange={() => change({ initialCondition: value })}
                  className="ui-radio"
                />
                {t(`wizard.condition.${value}`)}
              </label>
            ))}
          </div>
        </fieldset>
        <WizardField
          {...field("coolerMarket")}
          type="number"
          example="3.5"
          label={t("wizard.field.coolerMarket")}
          warning={coolerTempWarning(values.coolerMarket) ? t("wizard.warn.cooler") : null}
        />
      </div>
      <ShrimpMeasurementFields
        count={count}
        temperatures={values.shrimpTemperatures}
        lengths={values.shrimpLengths}
        visuals={values.shrimpVisuals}
        fallbackVisual={values.visualCheck}
        errors={errors}
        onChangeRow={setRow}
      />
      {photos && (
        <BatchPhotoPicker
          key={photos.key}
          prefix="purchase"
          title={t("wizard.photo.purchase")}
          hint={t("wizard.photo.format")}
          initialCaptions={photos.initialCaptions}
          initialFiles={photos.initialFiles}
          error={photos.error}
          onChange={photos.onChange}
        />
      )}
    </>
  );
}
