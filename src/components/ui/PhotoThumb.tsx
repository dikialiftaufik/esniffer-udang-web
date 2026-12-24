"use client";

import { useState } from "react";
import { useI18n } from "../../client/i18n/I18nProvider";
import { Icon } from "../shell/dashboard/icons";
import { CONTROL_ICON } from "./controls";
import PhotoViewer from "./PhotoViewer";

/** Miniatur foto yang bisa diperbesar; `className` menentukan ukurannya. */
export default function PhotoThumb({ src, alt, className = "h-20 w-full" }: { src: string; alt: string; className?: string }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const label = t("viewer.open", { name: alt });

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={label}
        title={label}
        className={`group relative block shrink-0 cursor-zoom-in overflow-hidden rounded-xl border border-[var(--bd)] p-0 ${className}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={alt} className="h-full w-full object-cover motion-safe:transition-transform motion-safe:duration-200 motion-safe:group-hover:scale-105" />
        <span aria-hidden="true" className="absolute bottom-1 right-1 flex h-6 w-6 items-center justify-center rounded-lg bg-black/60 text-white">
          <Icon name="expand" size={CONTROL_ICON} />
        </span>
      </button>
      {open && <PhotoViewer src={src} alt={alt} onClose={() => setOpen(false)} />}
    </>
  );
}
