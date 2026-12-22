import { translate, type MessageKey } from "../../src/client/i18n/translate.ts";
import { errorText } from "../../src/client/i18n/error-text.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

// Menjalankan komponen/hook asli tanpa DOM: sumbernya ditranspilasi, impornya
// diganti oleh pemanggil, dan hook React dasar disimulasikan untuk satu instance.
export type Element = { type: unknown; props: Record<string, unknown> };

type Slot = { value?: unknown; deps?: unknown[]; cleanup?: unknown };

export function createReactHarness() {
  let slots: Slot[] = [];
  let cursor = 0;
  let effects: Array<() => void> = [];
  let rerender: () => void = () => {};

  const changed = (a: unknown[] | undefined, b: unknown[] | undefined) =>
    !a || !b || a.length !== b.length || a.some((x, i) => x !== b[i]);

  const memo = (create: () => unknown, deps: unknown[]) => {
    const i = cursor++;
    if (!slots[i] || changed(slots[i].deps, deps))
      slots[i] = { value: create(), deps };
    return slots[i].value;
  };

  const react: Record<string, unknown> = {
    __esModule: true,
    Fragment: "fragment",
    createElement: (
      type: unknown,
      attributes: Record<string, unknown> | null,
      ...children: unknown[]
    ): Element => ({
      type,
      props: {
        ...attributes,
        ...(children.length ? { children } : {}),
      },
    }),
    useState: (initial: unknown) => {
      const i = cursor++;
      slots[i] ??= {
        value: typeof initial === "function" ? initial() : initial,
      };
      const slot = slots[i];
      return [
        slot.value,
        (next: unknown) => {
          slot.value = typeof next === "function" ? next(slot.value) : next;
        },
      ];
    },
    createContext: (value: unknown) => ({ value, Provider: "provider" }),
    useContext: (context: { value: unknown }) => context.value,
    // Seperti React: berlangganan sekali, dan notifikasi store memicu render
    // ulang. Tanpa notifikasi, nilai yang terakhir dirender tidak berubah.
    useSyncExternalStore: (
      subscribe: (listener: () => void) => () => void,
      read: () => unknown,
    ) => {
      const i = cursor++;
      if (!slots[i])
        slots[i] = { cleanup: subscribe(() => rerender()) };
      return read();
    },
    useRef: (initial: unknown) => memo(() => ({ current: initial }), []),
    useMemo: memo,
    useId: () => memo(() => `:r${cursor}:`, []),
    useCallback: (callback: unknown, deps: unknown[]) =>
      memo(() => callback, deps),
    useEffect: (run: () => unknown, deps?: unknown[]) => {
      const i = cursor++;
      if (!slots[i] || changed(slots[i].deps, deps)) {
        const previous = slots[i]?.cleanup;
        slots[i] = { deps, cleanup: previous };
        effects.push(() => {
          if (typeof previous === "function") previous();
          slots[i].cleanup = run();
        });
      }
    },
  };
  react.default = react;

  /** Memuat berkas `src/...` asli dengan impor dan global pengganti. */
  function load<T = Record<string, unknown>>(
    file: string,
    modules: Record<string, unknown>,
    globals: Record<string, unknown> = {},
  ): T {
    const code = ts.transpileModule(
      readFileSync(new URL(`../../${file}`, import.meta.url), "utf8"),
      {
        fileName: file,
        compilerOptions: {
          target: ts.ScriptTarget.ES2022,
          module: ts.ModuleKind.CommonJS,
          jsx: ts.JsxEmit.React,
          esModuleInterop: true,
        },
      },
    ).outputText;
    const exports = {};
    const require = (name: string) => {
      if (name === "react") return react;
      if (name.endsWith("/client/i18n/error-text.ts")) return { errorText };
      // Tes yang tidak peduli bahasa mendapat kamus Indonesia.
      if (name.endsWith("/client/i18n/I18nProvider") && !(name in modules))
        return {
          useI18n: () => ({
            locale: "id",
            setLocale() {},
            t: (key: MessageKey, params?: Record<string, string | number>) => translate("id", key, params),
          }),
        };
      assert.ok(name in modules, `Impor tak terduga di ${file}: ${name}`);
      return modules[name];
    };
    new Function(
      "exports",
      "require",
      "React",
      ...Object.keys(globals),
      code,
    )(exports, require, react, ...Object.values(globals));
    return exports as T;
  }

  /** Satu instance komponen/hook: `render()` ulang untuk membaca state terbaru. */
  function mount<T>(component: () => T) {
    slots = [];
    const instance = {
      current: undefined as T,
      render(): T {
        cursor = 0;
        effects = [];
        instance.current = component();
        const pending = effects;
        effects = [];
        for (const effect of pending) effect();
        return instance.current;
      },
      /** Seperti unmount React: jalankan semua cleanup efek yang masih aktif. */
      unmount() {
        for (const slot of slots) {
          if (typeof slot?.cleanup === "function") slot.cleanup();
          if (slot) slot.cleanup = undefined;
        }
      },
      /** Tunggu promise yang tertunda, lalu render sampai efek susulannya selesai. */
      async flush(): Promise<T> {
        for (let i = 0; i < 3; i += 1) {
          await new Promise<void>((resolve) => setImmediate(resolve));
          instance.render();
        }
        return instance.current;
      },
    };
    rerender = () => instance.render();
    instance.render();
    return instance;
  }

  return { load, mount };
}

/** Stub modul komponen: default export berupa penanda dengan nama tersebut. */
export function stubComponent(name: string, extra: object = {}) {
  const component = { [name]: () => null }[name];
  return { __esModule: true, default: component, ...extra };
}

/** Semua elemen di pohon, termasuk yang dikirim sebagai children. */
export function elements(tree: unknown): Element[] {
  if (Array.isArray(tree)) return tree.flatMap(elements);
  if (!tree || typeof tree !== "object" || !("props" in tree)) return [];
  const element = tree as Element;
  return [element, ...elements(element.props.children)];
}

export function textOf(tree: unknown): string {
  if (Array.isArray(tree)) return tree.map(textOf).join("");
  if (typeof tree === "string" || typeof tree === "number") return String(tree);
  if (tree && typeof tree === "object" && "props" in tree)
    return textOf((tree as Element).props.children);
  return "";
}

/** Elemen pertama yang tipenya (nama komponen atau tag) sama dengan `name`. */
export function findByType(tree: unknown, name: string): Element | undefined {
  return elements(tree).find(
    (e) =>
      e.type === name || (typeof e.type === "function" && e.type.name === name),
  );
}
