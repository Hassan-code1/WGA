"use client";

import { Moon, Sun } from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
} from "react";

export type ThemeMode = "light" | "dark";

export const THEME_STORAGE_KEY = "waveguide_theme_v1";

interface ThemeContextValue {
  theme: ThemeMode;
  setTheme: (next: ThemeMode) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function applyThemeToDom(theme: ThemeMode) {
  const root = document.documentElement;
  if (theme === "dark") {
    root.classList.add("dark");
    root.style.colorScheme = "dark";
  } else {
    root.classList.remove("dark");
    root.style.colorScheme = "light";
  }
}

function getDomThemeSnapshot(): ThemeMode {
  if (typeof document === "undefined") {
    return "light";
  }
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

function getServerThemeSnapshot(): ThemeMode {
  return "light";
}

function subscribeThemeChanges(callback: () => void): () => void {
  if (typeof document === "undefined") {
    return () => {};
  }

  const observer = new MutationObserver(callback);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });

  const handleStorage = (event: StorageEvent) => {
    if (event.key === THEME_STORAGE_KEY) {
      const next: ThemeMode = event.newValue === "dark" ? "dark" : "light";
      applyThemeToDom(next);
      callback();
    }
  };

  window.addEventListener("storage", handleStorage);
  return () => {
    observer.disconnect();
    window.removeEventListener("storage", handleStorage);
  };
}

/** Provides synchronized Light ("CST Studio Suite") and Dark ("CST Dark CAD") themes, defaulting to Light. */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const theme = useSyncExternalStore(
    subscribeThemeChanges,
    getDomThemeSnapshot,
    getServerThemeSnapshot
  );

  const setTheme = useCallback((next: ThemeMode) => {
    applyThemeToDom(next);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Ignore storage errors in restricted environments.
    }
  }, []);

  const toggleTheme = useCallback(() => {
    const current = getDomThemeSnapshot();
    setTheme(current === "dark" ? "light" : "dark");
  }, [setTheme]);

  const value = useMemo<ThemeContextValue>(
    () => ({ theme, setTheme, toggleTheme }),
    [theme, setTheme, toggleTheme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

/** Returns current theme mode and toggle actions. */
export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return ctx;
}

/** Compact header ribbon theme switcher with hydration-safe label and icon. */
export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const isMounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

  const isDark = isMounted && theme === "dark";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? "Switch to CST Studio Suite Light theme" : "Switch to CST Dark CAD theme"}
      title={isDark ? "Switch to CST Studio Suite Light theme" : "Switch to CST Dark CAD theme"}
      className="inline-flex items-center gap-1.5 rounded border border-white/20 bg-white/10 px-2.5 py-1.5 text-xs font-medium text-white transition-colors duration-150 hover:border-white/40 hover:bg-[var(--header-bg-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--header-bg)]"
    >
      {isDark ? (
        <>
          <Sun className="h-3.5 w-3.5 text-white" />
          <span className="hidden sm:inline">Light</span>
        </>
      ) : (
        <>
          <Moon className="h-3.5 w-3.5 text-white" />
          <span className="hidden sm:inline">Dark CAD</span>
        </>
      )}
    </button>
  );
}
