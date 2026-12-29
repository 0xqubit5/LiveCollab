"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
} from "react";
import { flushSync } from "react-dom";

type Theme = "dark" | "light";

type ThemeOrigin = {
  x: number;
  y: number;
};

type ThemeContextValue = {
  theme: Theme;
  toggleTheme: (origin?: ThemeOrigin) => void;
};

const THEME_STORAGE_KEY = "livecollab-theme";
const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

type ViewTransitionLike = {
  ready: Promise<void>;
  finished: Promise<void>;
};

type DocumentWithViewTransition = Document & {
  startViewTransition?: (updateCallback: () => void) => ViewTransitionLike;
};

const themeListeners = new Set<() => void>();

function notifyThemeListeners() {
  for (const listener of themeListeners) {
    listener();
  }
}

function readStoredTheme(): Theme {
  if (typeof window === "undefined") {
    return "dark";
  }
  try {
    const savedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
    return savedTheme === "light" || savedTheme === "dark" ? savedTheme : "dark";
  } catch {
    return "dark";
  }
}

function subscribeTheme(listener: () => void) {
  themeListeners.add(listener);
  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === THEME_STORAGE_KEY) {
      listener();
    }
  };
  window.addEventListener("storage", handleStorage);
  return () => {
    themeListeners.delete(listener);
    window.removeEventListener("storage", handleStorage);
  };
}

function getServerThemeSnapshot(): Theme {
  return "dark";
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const theme = useSyncExternalStore(
    subscribeTheme,
    readStoredTheme,
    getServerThemeSnapshot
  );
  const transitionIdRef = useRef(0);

  useEffect(() => {
    document.documentElement.classList.toggle("light", theme === "light");
  }, [theme]);

  const applyTheme = useCallback((nextTheme: Theme) => {
    document.documentElement.classList.toggle("light", nextTheme === "light");
    window.localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
    notifyThemeListeners();
  }, []);

  const toggleTheme = useCallback(
    (origin?: ThemeOrigin) => {
      const nextTheme: Theme = theme === "dark" ? "light" : "dark";
      const doc = document as DocumentWithViewTransition;
      const prefersReducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;

      if (!doc.startViewTransition || prefersReducedMotion) {
        applyTheme(nextTheme);
        return;
      }

      const x = origin?.x ?? window.innerWidth / 2;
      const y = origin?.y ?? window.innerHeight / 2;
      const endRadius = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y)
      );

      const root = document.documentElement;
      root.style.setProperty("--theme-x", `${x}px`);
      root.style.setProperty("--theme-y", `${y}px`);
      root.style.setProperty("--theme-r", `${endRadius}px`);
      root.classList.add("theme-capturing", "theme-transitioning");

      const clearTransitionVars = () => {
        root.style.removeProperty("--theme-x");
        root.style.removeProperty("--theme-y");
        root.style.removeProperty("--theme-r");
      };

      const currentId = ++transitionIdRef.current;
      let transition: ViewTransitionLike;
      try {
        transition = doc.startViewTransition(() => {
          flushSync(() => {
            applyTheme(nextTheme);
          });
        });
      } catch {
        if (transitionIdRef.current === currentId) {
          root.classList.remove("theme-capturing", "theme-transitioning");
          clearTransitionVars();
        }
        applyTheme(nextTheme);
        return;
      }

      transition.ready
        .catch(() => {})
        .finally(() => {
          if (transitionIdRef.current === currentId) {
            root.classList.remove("theme-capturing");
          }
        });

      transition.finished
        .catch(() => {})
        .finally(() => {
          if (transitionIdRef.current === currentId) {
            root.classList.remove("theme-transitioning");
            clearTransitionVars();
          }
        });
    },
    [applyTheme, theme]
  );

  const contextValue = useMemo(
    () => ({ theme, toggleTheme }),
    [theme, toggleTheme]
  );

  return (
    <ThemeContext.Provider value={contextValue}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used inside ThemeProvider");
  }
  return context;
}
