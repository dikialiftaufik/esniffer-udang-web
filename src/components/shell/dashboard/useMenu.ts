"use client";

import type React from "react";
import { useCallback, useEffect, useRef, useState } from "react";

const ITEM_SELECTOR =
  '[role="menuitem"],[role="menuitemradio"],[role="option"]';

interface UseMenuOptions {
  /** Menu (bukan dialog) ditutup saat Tab keluar, seperti `UserMenu`. */
  closeOnTab?: boolean;
  /** Fokus item pertama (atau yang terpilih) saat dibuka. */
  focusFirst?: boolean;
}

/**
 * Pola menu-button WAI-APG yang dipakai `UserMenu`: klik di luar menutup, Esc
 * menutup dan mengembalikan fokus ke pemicu, panah atas/bawah/Home/End
 * berpindah item. Item dicari dari `[role=menuitem|menuitemradio|option]`
 * di dalam `panelRef`.
 */
export function useMenu({ closeOnTab = true, focusFirst = true }: UseMenuOptions = {}) {
  const [isOpen, setIsOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const items = useCallback(
    () =>
      Array.from(
        panelRef.current?.querySelectorAll<HTMLElement>(ITEM_SELECTOR) ?? [],
      ).filter((el) => !el.hasAttribute("disabled")),
    [],
  );

  const close = useCallback((returnFocus: boolean) => {
    setIsOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node))
        setIsOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsOpen(false);
        triggerRef.current?.focus();
      } else if (e.key === "Tab" && closeOnTab) {
        setIsOpen(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen, closeOnTab]);

  useEffect(() => {
    if (!isOpen || !focusFirst) return;
    const list = items();
    const selected = list.find(
      (el) =>
        el.getAttribute("aria-checked") === "true" ||
        el.getAttribute("aria-selected") === "true",
    );
    (selected ?? list[0])?.focus();
  }, [isOpen, focusFirst, items]);

  const onPanelKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      const list = items();
      if (list.length === 0) return;
      const index = list.indexOf(document.activeElement as HTMLElement);
      const go = (next: number) => {
        e.preventDefault();
        list[((next % list.length) + list.length) % list.length].focus();
      };
      if (e.key === "ArrowDown") go(index + 1);
      else if (e.key === "ArrowUp") go(index < 0 ? -1 : index - 1);
      else if (e.key === "Home") go(0);
      else if (e.key === "End") go(list.length - 1);
    },
    [items],
  );

  return {
    isOpen,
    toggle: () => setIsOpen((v) => !v),
    close,
    rootRef,
    triggerRef,
    panelRef,
    onPanelKeyDown,
  };
}
