"use client";

import { useI18n } from "../../../../client/i18n/I18nProvider";
import type { SessionItem } from "../../model/view-types.ts";
import { BOX, HINT, LABEL, SUBTITLE } from "./styles.ts";

/** Sesi sudah tercipta: ringkasan baca-saja; koreksi lewat detail kelompok. */
export default function SessionSummary({ session }: { session: SessionItem }) {
  const { t, locale } = useI18n();
  const number = (value: number | null, unit: string) =>
    value === null ? "—" : `${value.toLocaleString(locale === "id" ? "id-ID" : "en-US")} ${unit}`;
  return (
    <section className={BOX}>
      <h3 className={SUBTITLE}>{t("wizard.session.title", { code: session.timepointCode })}</h3>
      <dl className="m-0 grid gap-3 md:grid-cols-3">
        {[
          [t("wizard.session.status"), t(`wizard.session.${session.status}`)],
          [t("wizard.rows.meanTemp"), number(session.shrimpTempC, "°C")],
          [t("wizard.field.totalWeight"), number(session.shrimpWeightG, "g")],
        ].map(([label, value]) => (
          <div key={label}>
            <dt className={HINT}>{label}</dt>
            <dd className={`${LABEL} m-0`}>{value}</dd>
          </div>
        ))}
      </dl>
      <p className={HINT}>{t("wizard.session.hint")}</p>
    </section>
  );
}
