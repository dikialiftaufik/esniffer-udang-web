import assert from "node:assert/strict";
import test from "node:test";
import { createReactHarness, elements } from "../../../../helpers/react-harness.ts";
import * as calibration from "../../../../../src/shared/calibration/calibration.ts";
import * as datetime from "../../../../../src/shared/time/datetime.ts";

function reopenButtons(endedAtUtc: string | null) {
  const harness = createReactHarness();
  const Stub = () => null;
  const { default: Section } = harness.load<{ default: (p: object) => unknown }>(
    "src/features/batches/components/BatchGroupsSection.tsx",
    {
      "../../../components/ui/icons": { CameraIcon: Stub, PencilIcon: Stub, RepeatIcon: Stub },
      "../../../shared/calibration/calibration.ts": calibration,
      "../../../shared/time/datetime.ts": datetime,
      "./detail-presentation.tsx": {
        DEFAULT_DURATION_SECONDS: 60, DataPair: Stub, EM_DASH: "—", SD_TIMEPOINTS: ["H0"], SR_TIMEPOINTS: ["H0"],
        btnAksi: "", btnGhost: "", btnPrimary: "", cardCls: "", num: String, tabelNumFmt: { format: String },
      },
      "./GroupCalibrationPanel.tsx": { __esModule: true, default: Stub },
    },
  );
  const session = {
    sessionId: "s1", status: "incomplete", timepointCode: "H0", elapsedHours: 0,
    startedAtUtc: null, endedAtUtc: null, deviceId: null, chamberId: null,
  };
  const group = {
    groupId: "g1", storageCondition: "room_temp", sampleShrimpCount: 4, chamberId: null,
    endedAtUtc, sessions: [session],
  };
  const noop = () => null;
  const tree = harness.mount(() =>
    Section({
      batch: { sampleGroups: [group], photos: [] },
      chamberName: () => "",
      isAdmin: true,
      locked: false,
      coldChamberDraft: {},
      savingColdChamber: null,
      coldChamberErrors: {},
      chambers: [],
      deviceLabel: () => null,
      deviceForChamber: () => null,
      busy: false,
      sessions: {
        usedCodes: () => new Set(["H0"]), tpSel: {}, customTp: {}, suggestNext: () => "",
        deletingSession: false, cleaning: {}, chSel: {}, tahapOf: () => 1, handleReopen: noop,
      },
      calibration: { calibRun: {}, nowMs: 0, calibMinsFor: () => [], calibBusy: null, calibMetaText: noop },
    }),
  );
  return elements(tree.current).filter(
    (e) => e.type === "button" && String(e.props["aria-label"]).startsWith("Ulangi tahap"),
  ).length;
}

test("tombol ulangi tahap hilang setelah pengujian grup diakhiri", () => {
  assert.equal(reopenButtons(null), 1);
  assert.equal(reopenButtons("2026-12-01T00:00:00.000Z"), 0);
});
