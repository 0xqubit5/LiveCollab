"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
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

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

type ViewTransitionLike = {
  ready: Promise<void>;
  finished: Promise<void>;
};

type DocumentWithViewTransition = Document & {
  startViewTransition?: (updateCallback: () => void) => ViewTransitionLike;
};

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<Theme>("dark");
  const transitionIdRef = useRef(0);
  const hasHydratedRef = useRef(false);

  useEffect(() => {
    const savedTheme = window.localStorage.getItem("livecollab-theme");
    hasHydratedRef.current = true;
    if (savedTheme === "light" || savedTheme === "dark") {
      document.documentElement.classList.toggle("light", savedTheme === "light");
      setTheme(savedTheme);
    }
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle("light", theme === "light");
    if (hasHydratedRef.current) {
      window.localStorage.setItem("livecollab-theme", theme);
    }
  }, [theme]);

  const applyTheme = (nextTheme: Theme) => {
    document.documentElement.classList.toggle("light", nextTheme === "light");
    window.localStorage.setItem("livecollab-theme", nextTheme);
    setTheme(nextTheme);
  };

  const toggleTheme = (origin?: ThemeOrigin) => {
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

    const currentId = ++transitionIdRef.current;
    const transition = doc.startViewTransition(() => {
      flushSync(() => {
        applyTheme(nextTheme);
      });
    });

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
        }
      });
  };

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme }}>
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
