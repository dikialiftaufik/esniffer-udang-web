"use client";

import { useI18n } from "../../../client/i18n/I18nProvider";
import { Icon } from "./icons";
import { iconButton } from "./styles";
import { useTheme } from "./useTheme";

/** Tombol ganti tema terang/gelap; label menyebut tema aktif dan aksinya. */
export default function ThemeToggle() {
  const { t } = useI18n();
  const { theme, setTheme } = useTheme();
  const label = t(theme === "dark" ? "nav.themeDark" : "nav.themeLight");

  return (
    <button
      type="button"
      onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
      aria-label={label}
      title={label}
      className={iconButton}
    >
      <Icon name={theme === "dark" ? "moon" : "sun"} />
    </button>
  );
}
