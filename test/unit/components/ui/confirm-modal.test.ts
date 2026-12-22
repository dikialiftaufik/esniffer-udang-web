import assert from "node:assert/strict";
import test from "node:test";
import { createReactHarness, elements, findByType, stubComponent, textOf } from "../../../helpers/react-harness.ts";
import { i18nStub } from "../../../helpers/i18n.ts";

function mount(onConfirm: () => unknown) {
  const harness = createReactHarness();
  const { default: Modal } = harness.load<{ default: (props: object) => unknown }>("src/components/ui/ConfirmModal.tsx", {
    "../../client/i18n/I18nProvider": i18nStub,
    "../shell/dashboard/icons": { Icon: () => null },
    "./ModalShell": stubComponent("ModalShell"),
    "./SuccessModal": { SuccessBody: stubComponent("SuccessBody").default },
    "./controls": { BUTTON: "n", BUTTON_DANGER: "d", CONTROL_ICON: 16 },
  });
  let closed = 0;
  const ui = harness.mount(() =>
    Modal({
      title: "Yakin?",
      message: "Akan hilang.",
      confirmLabel: "Hapus draf",
      cancelLabel: "Batal",
      successMessage: "Draf sudah dihapus.",
      error: "Belum terhapus.",
      onConfirm,
      onCancel: () => (closed += 1),
    }),
  );
  const press = async () => {
    const button = elements(ui.current).find((e) => e.type === "button" && textOf(e) === "Hapus draf")!;
    (button.props.onClick as () => void)();
    await new Promise((resolve) => setImmediate(resolve));
    ui.render();
  };
  return { ui, press, closed: () => closed };
}

test("aksi berhasil mengganti isi dialog dengan tampilan berhasil, tanpa langsung menutup", async () => {
  const m = mount(async () => true);
  await m.press();
  assert.equal(findByType(m.ui.current, "SuccessBody")?.props.message, "Draf sudah dihapus.");
  assert.equal(m.closed(), 0);
});

test("aksi gagal tidak menampilkan berhasil dan menulis alasannya", async () => {
  const m = mount(async () => false);
  await m.press();
  assert.equal(findByType(m.ui.current, "SuccessBody"), undefined);
  assert.match(textOf(m.ui.current), /Belum terhapus\./);
});
