"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useI18n } from "../../../../client/i18n/I18nProvider";
import ChoiceModal from "../../../../components/ui/ChoiceModal";

/** Menahan perpindahan halaman selagi ada isian yang belum disimpan. */
export default function LeaveGuard({ dirty }: { dirty: boolean }) {
  const { t } = useI18n();
  const router = useRouter();
  const [href, setHref] = useState<string | null>(null);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    // Tautan di dalam aplikasi (termasuk navbar) tidak memicu beforeunload.
    const guard = (event: MouseEvent) => {
      const link = (event.target as Element).closest?.("a[href]");
      if (!link || link.hasAttribute("download")) return;
      // Membuka di tab/jendela lain tidak meninggalkan halaman ini.
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || link.getAttribute("target") === "_blank")
        return;
      event.preventDefault();
      event.stopPropagation();
      setHref(link.getAttribute("href"));
    };
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", guard, true);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", guard, true);
    };
  }, [dirty]);

  if (href === null) return null;
  return (
    <ChoiceModal
      title={t("capture.leave.title")}
      message={t("wizard.edit.leave")}
      cancelLabel={t("capture.leave.stay")}
      confirmLabel={t("capture.leave.go")}
      confirmIcon="arrowRight"
      onCancel={() => setHref(null)}
      onConfirm={() => {
        setHref(null);
        router.push(href);
      }}
    />
  );
}
