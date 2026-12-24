"use client";

import { useI18n } from "../../../../client/i18n/I18nProvider";
import { isColdChainCompliant } from "../../../../shared/dataset/dataset.ts";
import { coolerTempWarning, parseFormNumber, shrimpRowCount } from "../../model/batch-wizard.ts";
import { travelDuration } from "../../model/wizard-view.ts";
import BatchPhotoPicker from "../BatchPhotoPicker";
import WizardField, { type StageProps } from "./WizardField.tsx";
import { GRID, HINT, TITLE } from "./styles.ts";

export default function ArrivalStage({ values, errors, change, photos }: StageProps) {
  const { t } = useI18n();
  const travel = travelDuration(values.departedAt, values.arrivedAt);
  const late =
    travel !== null &&
    !isColdChainCompliant(new Date(0), new Date((travel.hours * 60 + travel.minutes) * 60_000));
  const field = (key: "arrivedAt" | "coolerLab" | "sampleShrimpCountRoomTemp" | "sampleShrimpCountCold") => ({
    id: key,
    value: values[key],
    error: errors[key],
    onChange: (value: string) => change({ [key]: value }),
  });
  const countWarning = (value: string) =>
    parseFormNumber(value) !== null && Number(value) > 10 ? t("wizard.warn.count") : null;
  const bought = shrimpRowCount(values.shrimpCount);
  const boughtHint = bought ? t("wizard.arrival.bought", { count: bought }) : undefined;
  return (
    <>
      <div className="flex flex-col gap-1">
        <h2 className={TITLE}>{t("wizard.stage.arrival")}</h2>
        <p className={HINT}>{t("wizard.arrival.desc")}</p>
      </div>
      <div className={GRID}>
        <WizardField {...field("arrivedAt")} type="datetime-local" label={t("wizard.field.arrivedAt")} />
        <WizardField
          {...field("coolerLab")}
          type="number"
          example="3.5"
          label={t("wizard.field.coolerLab")}
          warning={coolerTempWarning(values.coolerLab) ? t("wizard.warn.cooler") : null}
        />
        <WizardField
          {...field("sampleShrimpCountRoomTemp")}
          type="number"
          example="4"
          label={t("wizard.field.countRoom")}
          hint={boughtHint}
          warning={countWarning(values.sampleShrimpCountRoomTemp)}
        />
        <WizardField
          {...field("sampleShrimpCountCold")}
          type="number"
          example="4"
          label={t("wizard.field.countCold")}
          hint={boughtHint}
          warning={countWarning(values.sampleShrimpCountCold)}
        />
        <WizardField
          id="duration"
          wide
          readOnly
          label={t("wizard.field.duration")}
          value={travel ? t("wizard.duration", { hours: travel.hours, minutes: travel.minutes }) : "—"}
          hint={t("wizard.duration.hint")}
        />
      </div>
      {late && (
        <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-[var(--wbd)] bg-[var(--wbg)] p-3 text-sm leading-5 text-[var(--wtx)]">
          <input
            id="deviationAck"
            type="checkbox"
            className="ui-checkbox"
            checked={values.deviationAck}
            onChange={(e) => change({ deviationAck: e.target.checked, arrivedAt: values.arrivedAt })}
          />
          {t("wizard.duration.deviation")}
        </label>
      )}
      {photos && (
        <BatchPhotoPicker
          key={photos.key}
          prefix="arrival"
          title={t("wizard.photo.arrival")}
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
