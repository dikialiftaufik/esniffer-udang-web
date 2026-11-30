import assert from "node:assert/strict";
import test from "node:test";
import * as dataset from "../../../../../src/shared/dataset/dataset.ts";
import {
  createReactHarness,
  elements,
  textOf,
} from "../../../../helpers/react-harness.ts";

type Group = { files: File[]; captions: string[] };

function setup(initialCaptions?: string[]) {
  const harness = createReactHarness();
  const picker = harness.load<{ default: (props: unknown) => unknown }>(
    "src/features/batches/components/BatchPhotoPicker.tsx",
    {
      "../../../shared/dataset/dataset.ts": dataset,
      "./PhotoUploadControls": {
        CAPTION_PLACEHOLDER: "",
        CaptionGuide: () => null,
        PhotoSourcePicker: function PhotoSourcePicker() {
          return null;
        },
      },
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
      onChange: (group: Group) => reports.push(group),
    }),
  );
  const choose = (...names: string[]) => {
    const source = elements(ui.current).find(
      (e) =>
        typeof e.type === "function" && e.type.name === "PhotoSourcePicker",
    )!;
    const files = names.map(
      (name) => new File(["x"], name, { type: "image/jpeg" }),
    );
    (source.props.onFiles as (f: unknown, i: unknown) => void)(files, {
      value: "",
    });
    ui.render();
  };
  const captionInputs = () =>
    elements(ui.current)
      .filter((e) => e.type === "input")
      .map((e) => e.props.value);
  const click = (label: string) => {
    const button = elements(ui.current).find(
      (e) => e.type === "button" && e.props["aria-label"] === label,
    )!;
    (button.props.onClick as () => void)();
    ui.render();
  };
  return { ui, reports, choose, captionInputs, click };
}

test("caption draf yang dipulihkan tampil sebelum foto dipilih ulang", () => {
  const h = setup(["Tampak atas", "Tampak samping"]);
  const shown = textOf(h.ui.current);
  assert.match(shown, /Caption tersimpan/);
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
  assert.doesNotMatch(textOf(h.ui.current), /Caption tersimpan/);
});

test("menghapus foto membuang caption foto itu, caption yang menunggu tetap ada", () => {
  const h = setup(["satu", "dua", "tiga"]);
  h.choose("a.jpg", "b.jpg");
  h.click("Hapus foto 1");
  assert.deepEqual(h.captionInputs(), ["dua"]);
  assert.deepEqual(h.reports.at(-1)!.captions, ["dua", "tiga"]);
});

test("tanpa draf, foto baru mulai dengan caption kosong", () => {
  const h = setup();
  assert.doesNotMatch(textOf(h.ui.current), /Caption tersimpan/);
  h.choose("a.jpg");
  assert.deepEqual(h.captionInputs(), [""]);
  assert.deepEqual(h.reports.at(-1)!.captions, [""]);
});
