import assert from "node:assert/strict";
import test from "node:test";
import * as controls from "../../../../../src/components/ui/controls.ts";
import * as dataset from "../../../../../src/shared/dataset/dataset.ts";
import { i18nStub } from "../../../../helpers/i18n.ts";
import {
  createReactHarness,
  elements,
  findByType,
  stubComponent,
  textOf,
} from "../../../../helpers/react-harness.ts";

type Group = { files: File[]; captions: string[] };

function setup(initialCaptions?: string[], initialFiles?: File[]) {
  const harness = createReactHarness();
  const picker = harness.load<{ default: (props: unknown) => unknown }>(
    "src/features/batches/components/BatchPhotoPicker.tsx",
    {
      "../../../shared/dataset/dataset.ts": dataset,
      "../../../client/i18n/I18nProvider": i18nStub,
      "../../../components/shell/dashboard/icons": { Icon: () => null },
      "../../../components/ui/controls": controls,
      "../../../components/ui/PhotoViewer": { __esModule: true, default: () => null },
      "../../../components/ui/ConfirmModal": stubComponent("ConfirmModal"),
      "../../../components/ui/useFileDrop": harness.load("src/components/ui/useFileDrop.ts", {}),
      "./wizard/styles.ts": createReactHarness().load("src/features/batches/components/wizard/styles.ts", {}),
    },
    { URL: { createObjectURL: () => `blob:${Math.random()}`, revokeObjectURL() {} } },
  ).default;
  const reports: Group[] = [];
  const ui = harness.mount(() =>
    picker({
      prefix: "photos",
      title: "Foto",
      hint: "",
      initialCaptions,
      initialFiles,
      onChange: (group: Group) => reports.push(group),
    }),
  );
  const picker_ = () => elements(ui.current).find((e) => e.type === "input" && e.props.type === "file")!;
  const choose = (...names: string[]) => {
    const files = names.map((name) => new File(["x"], name, { type: "image/jpeg" }));
    (picker_().props.onChange as (e: unknown) => void)({ target: { files, value: "" } });
    ui.render();
  };
  const captionInputs = () =>
    elements(ui.current)
      .filter((e) => e.type === "input" && e.props.type === "text")
      .map((e) => e.props.value);
  const click = (label: string) => {
    const button = elements(ui.current).find(
      (e) => e.type === "button" && e.props["aria-label"] === label,
    )!;
    (button.props.onClick as () => void)();
    ui.render();
  };
  const answer = (which: "onConfirm" | "onCancel") => {
    (findByType(ui.current, "ConfirmModal")!.props[which] as () => void)();
    ui.render();
  };
  const drop = (...names: string[]) => {
    const zone = elements(ui.current).find((e) => e.type === "fieldset")!;
    const files = names.map((name) => new File(["x"], name, { type: name.endsWith(".jpg") ? "image/jpeg" : "text/plain" }));
    (zone.props.onDrop as (e: unknown) => void)({ preventDefault() {}, dataTransfer: { types: ["Files"], files } });
    ui.render();
  };
  return { ui, reports, choose, captionInputs, click, answer, drop, input: picker_ };
}

test("caption draf yang dipulihkan tampil sebelum foto dipilih ulang", () => {
  const h = setup(["Tampak atas", "Tampak samping"]);
  const shown = textOf(h.ui.current);
  assert.match(shown, /Keterangan foto tersimpan/);
  assert.match(shown, /Tampak atas/);
  assert.match(shown, /Tampak samping/);
});

test("memilih foto mengisi caption tersimpan sesuai urutan, bukan menimpanya", () => {
  const h = setup(["Tampak atas", "Tampak samping"]);
  h.choose("a.jpg");
  assert.deepEqual(h.captionInputs(), ["Tampak atas"]);
  assert.deepEqual(h.reports.at(-1)!.captions, [
    "Tampak atas",
    "Tampak samping",
  ]);
  assert.match(textOf(h.ui.current), /Tampak samping/);

  h.choose("b.jpg", "c.jpg");
  assert.deepEqual(h.captionInputs(), ["Tampak atas", "Tampak samping", ""]);
  assert.doesNotMatch(textOf(h.ui.current), /Keterangan foto tersimpan/);
});

test("menghapus foto membuang caption foto itu, caption yang menunggu tetap ada", () => {
  const h = setup(["satu", "dua", "tiga"]);
  h.choose("a.jpg", "b.jpg");
  h.click("Hapus foto 1");
  h.answer("onCancel");
  assert.deepEqual(h.captionInputs(), ["satu", "dua"]);
  h.click("Hapus foto 1");
  h.answer("onConfirm");
  assert.deepEqual(h.captionInputs(), ["dua"]);
  assert.deepEqual(h.reports.at(-1)!.captions, ["dua", "tiga"]);
});

test("tanpa draf, foto baru mulai dengan caption kosong", () => {
  const h = setup();
  assert.doesNotMatch(textOf(h.ui.current), /Keterangan foto tersimpan/);
  h.choose("a.jpg");
  assert.deepEqual(h.captionInputs(), [""]);
  assert.deepEqual(h.reports.at(-1)!.captions, [""]);
});

test("hanya JPG/PNG, tanpa teks batas ukuran atau webp", () => {
  const h = setup();
  assert.equal(h.input().props.accept, dataset.PHOTO_ACCEPT);
  assert.doesNotMatch(textOf(h.ui.current), /webp|2 ?MB|maksimal/i);
  assert.equal(i18nStub.useI18n().t("wizard.photo.format"), "JPG atau PNG.");
});

test("foto yang dipulihkan dari draf tampil bersama captionnya", () => {
  const h = setup(["Tampak atas"], [new File(["x"], "a.jpg", { type: "image/jpeg" })]);
  h.ui.render();
  assert.deepEqual(h.captionInputs(), ["Tampak atas"]);
  assert.doesNotMatch(textOf(h.ui.current), /Keterangan foto tersimpan/);
});

test("foto bisa diseret ke pemilih; berkas bukan gambar ditolak dengan pesan", () => {
  const h = setup();
  h.drop("a.jpg", "catatan.txt");
  assert.equal(h.reports.at(-1)!.files.length, 1);
  assert.deepEqual(h.captionInputs(), [""]);
  assert.match(textOf(h.ui.current), new RegExp(i18nStub.useI18n().t("wizard.photo.skipped")));
});
