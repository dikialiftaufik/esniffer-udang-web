import assert from "node:assert/strict";
import test from "node:test";
import * as chamberName from "../../../../../src/client/i18n/chamber-name.ts";
import * as format from "../../../../../src/client/i18n/format.ts";
import * as detail from "../../../../../src/features/batches/model/detail-view.ts";
import * as result from "../../../../../src/features/batches/model/result-view.ts";
import { CARD_ORDER } from "../../../../../src/features/chambers/client/sensor-cards.ts";
import * as datetime from "../../../../../src/shared/time/datetime.ts";
import { createReactHarness, findByType, stubComponent, textOf } from "../../../../helpers/react-harness.ts";

async function page(options: { batchId?: string; readings?: object[] } = {}) {
  const readings = options.readings ?? [];
  const session = {
    sessionId: "s1", groupId: "g1", batchId: options.batchId ?? "BT-1", timepointCode: "H0",
    elapsedHours: 0, startedAtUtc: "2026-01-01T00:00:00.000Z", endedAtUtc: "2026-01-01T00:15:00.000Z",
    durationSeconds: 900, shrimpTempC: null, shrimpWeightG: null, status: "complete",
    chamber: null, device: null, photos: [],
  };
  const batch = {
    sampleGroups: [{ groupId: "g1", storageCondition: "cold", sessions: [{ ...session, shrimpTemps: [] }] }],
  };
  const data = {
    session,
    metrics: { totalReadings: readings.length, baselineCount: 0, sampleCount: readings.length },
    quality: null,
    readings,
  };
  const apiFetch = async (url: string) =>
    new Response(JSON.stringify({ data: url.includes("/readings") ? data : batch }));
  const auth = { user: { id: "u1" }, isLoading: false, apiFetch };
  const harness = createReactHarness();
  const { default: Page } = harness.load<{ default: (props: { chart: () => null }) => unknown }>(
    "src/features/batches/pages/SessionResultPage.tsx",
    {
      "next/link": stubComponent("Link"),
      "next/navigation": {
        useParams: () => ({ batchId: "BT-1", sessionId: "s1" }),
        useRouter: () => ({ replace() {} }),
      },
      "../../../client/i18n/chamber-name.ts": chamberName,
      "../../../client/i18n/format": format,
      "../../../components/shell/dashboard/icons": { Icon: () => null },
      "../../../components/shell/dashboard/PageHeader": stubComponent("PageHeader"),
      "../../../components/ui/controls": { BUTTON_PRIMARY: "", CONTROL_ICON: 16, LINK_BACK: "" },
      "../../../components/ui/PhotoThumb": stubComponent("PhotoThumb"),
      "../../../components/ui/SuccessNotice": stubComponent("SuccessNotice"),
      "../../../shared/time/datetime.ts": datetime,
      "../../auth/client/AuthProvider": { useAuth: () => auth },
      "../client/result-flash.ts": { peekResultFlash: () => null, setResultFlash() {} },
      "../components/detail/ResultCharts": stubComponent("ResultCharts"),
      "../components/quality/DataQualityCard.tsx": stubComponent("DataQualityCard"),
      "../components/wizard/styles.ts": { HINT: "", LABEL: "", PANEL: "", SUBTITLE: "" },
      "../model/detail-view.ts": detail,
    },
  );
  return harness.mount(() => Page({ chart: () => null })).flush();
}

test("tanpa pembacaan: card tanpa total, pilihan sensor dan grafik tetap tampil", async () => {
  const tree = await page();
  const card = findByType(tree, "DataQualityCard")!;
  assert.equal(card.props.status, "ready");
  assert.equal(card.props.totals, undefined);
  assert.ok(findByType(tree, "ResultCharts"));
});

test("tahap milik kelompok lain: tidak ditemukan", async () => {
  const tree = await page({ batchId: "BT-2" });
  assert.match(textOf(tree), /tidak ditemukan/);
  assert.equal(findByType(tree, "DataQualityCard"), undefined);
});

test("urutan sensor mengikuti kartu chamber", () => {
  const order = [...result.GAS_SENSORS, ...result.CLIMATE_SENSORS].map(
    (key) => ({ temperature: "temp", humidity: "hum" } as Record<string, string>)[key] ?? key,
  );
  assert.deepEqual(order, [...CARD_ORDER]);
});
