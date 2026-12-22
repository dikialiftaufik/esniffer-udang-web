"use client";

import { useEffect, useState, type DragEvent } from "react";

const hasFiles = (types: ArrayLike<string> | undefined) => Array.from(types ?? []).includes("Files");

/**
 * Area lepas berkas. Selama terpasang, berkas yang dilepas di luar area juga
 * ditahan agar browser tidak membukanya dan meninggalkan halaman.
 */
export function useFileDrop(onFiles: (files: File[]) => void) {
  const [over, setOver] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const block = (e: globalThis.DragEvent) => {
      if (hasFiles(e.dataTransfer?.types)) e.preventDefault();
    };
    window.addEventListener("dragover", block);
    window.addEventListener("drop", block);
    return () => {
      window.removeEventListener("dragover", block);
      window.removeEventListener("drop", block);
    };
  }, []);

  return {
    over,
    handlers: {
      onDragOver: (e: DragEvent) => {
        if (!hasFiles(e.dataTransfer.types)) return;
        e.preventDefault();
        setOver(true);
      },
      onDragLeave: (e: DragEvent) => {
        // Berpindah antar anak elemen bukan berarti keluar dari area.
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
      },
      onDrop: (e: DragEvent) => {
        if (!hasFiles(e.dataTransfer.types)) return;
        e.preventDefault();
        setOver(false);
        onFiles(Array.from(e.dataTransfer.files));
      },
    },
  };
}
