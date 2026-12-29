import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider, useTheme } from "./ThemeProvider";

const THEME_STORAGE_KEY = "livecollab-theme";
const TRANSITION_CLASSES = ["light", "theme-capturing", "theme-transitioning"];
const TRANSITION_VARS = ["--theme-x", "--theme-y", "--theme-r"];

function ThemeConsumer() {
  const { theme, toggleTheme } = useTheme();
  return (
    <div>
      <span data-testid="theme">{theme}</span>
      <button type="button" onClick={() => toggleTheme()}>
        Toggle
      </button>
      <button type="button" onClick={() => toggleTheme({ x: 10, y: 20 })}>
        Toggle with origin
      </button>
    </div>
  );
}

describe("ThemeProvider", () => {
  let originalStartViewTransition: PropertyDescriptor | undefined;

  beforeEach(() => {
    originalStartViewTransition = Object.getOwnPropertyDescriptor(
      document,
      "startViewTransition"
    );
    window.localStorage.clear();
    document.documentElement.classList.remove(...TRANSITION_CLASSES);
    for (const cssVar of TRANSITION_VARS) {
      document.documentElement.style.removeProperty(cssVar);
    }
  });

  afterEach(() => {
    window.localStorage.clear();
    document.documentElement.classList.remove(...TRANSITION_CLASSES);
    for (const cssVar of TRANSITION_VARS) {
      document.documentElement.style.removeProperty(cssVar);
    }
    if (originalStartViewTransition) {
      Object.defineProperty(
        document,
        "startViewTransition",
        originalStartViewTransition
      );
    } else {
      Reflect.deleteProperty(document, "startViewTransition");
    }
    vi.restoreAllMocks();
  });

  it("defaults to dark theme without adding the light class", () => {
    render(
      <ThemeProvider>
        <ThemeConsumer />
      </ThemeProvider>
    );

    expect(screen.getByTestId("theme")).toHaveTextContent("dark");
    expect(document.documentElement.classList.contains("light")).toBe(false);
  });

  it("restores a saved light theme from localStorage", async () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, "light");

    render(
      <ThemeProvider>
        <ThemeConsumer />
      </ThemeProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId("theme")).toHaveTextContent("light");
    });
    expect(document.documentElement.classList.contains("light")).toBe(true);
  });

  it("ignores invalid saved theme values and keeps dark theme", () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, "invalid");

    render(
      <ThemeProvider>
        <ThemeConsumer />
      </ThemeProvider>
    );

    expect(screen.getByTestId("theme")).toHaveTextContent("dark");
    expect(document.documentElement.classList.contains("light")).toBe(false);
  });

  it("toggles between dark and light, updating documentElement and localStorage", async () => {
    const user = userEvent.setup();

    render(
      <ThemeProvider>
        <ThemeConsumer />
      </ThemeProvider>
    );

    const toggleButton = screen.getByRole("button", { name: "Toggle" });
    await user.click(toggleButton);

    expect(screen.getByTestId("theme")).toHaveTextContent("light");
    expect(document.documentElement.classList.contains("light")).toBe(true);
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("light");

    await user.click(toggleButton);

    expect(screen.getByTestId("theme")).toHaveTextContent("dark");
    expect(document.documentElement.classList.contains("light")).toBe(false);
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");
  });

  it("runs startViewTransition with origin and clears transition classes when settled", async () => {
    const user = userEvent.setup();
    let resolveReady!: () => void;
    let resolveFinished!: () => void;

    const ready = new Promise<void>((resolve) => {
      resolveReady = resolve;
    });
    const finished = new Promise<void>((resolve) => {
      resolveFinished = resolve;
    });

    const startViewTransition = vi.fn((update: () => void) => {
      update();
      return { ready, finished };
    });

    Object.defineProperty(document, "startViewTransition", {
      configurable: true,
      writable: true,
      value: startViewTransition,
    });

    render(
      <ThemeProvider>
        <ThemeConsumer />
      </ThemeProvider>
    );

    await user.click(
      screen.getByRole("button", { name: "Toggle with origin" })
    );

    expect(startViewTransition).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("theme")).toHaveTextContent("light");
    expect(document.documentElement.classList.contains("light")).toBe(true);
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("light");
    expect(document.documentElement.style.getPropertyValue("--theme-x")).toBe(
      "10px"
    );
    expect(document.documentElement.style.getPropertyValue("--theme-y")).toBe(
      "20px"
    );
    expect(
      document.documentElement.classList.contains("theme-capturing")
    ).toBe(true);
    expect(
      document.documentElement.classList.contains("theme-transitioning")
    ).toBe(true);

    resolveReady();
    await waitFor(() => {
      expect(
        document.documentElement.classList.contains("theme-capturing")
      ).toBe(false);
    });
    expect(
      document.documentElement.classList.contains("theme-transitioning")
    ).toBe(true);

    resolveFinished();
    await waitFor(() => {
      expect(
        document.documentElement.classList.contains("theme-transitioning")
      ).toBe(false);
    });
  });

  it("skips startViewTransition when prefers-reduced-motion matches", async () => {
    const user = userEvent.setup();
    const startViewTransition = vi.fn();

    Object.defineProperty(document, "startViewTransition", {
      configurable: true,
      writable: true,
      value: startViewTransition,
    });

    vi.spyOn(window, "matchMedia").mockImplementation((query: string) => ({
      matches: query === "(prefers-reduced-motion: reduce)",
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));

    render(
      <ThemeProvider>
        <ThemeConsumer />
      </ThemeProvider>
    );

    await user.click(screen.getByRole("button", { name: "Toggle" }));

    expect(startViewTransition).not.toHaveBeenCalled();
    expect(screen.getByTestId("theme")).toHaveTextContent("light");
    expect(document.documentElement.classList.contains("light")).toBe(true);
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("light");
  });

  it("throws when useTheme is called outside ThemeProvider", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});

    expect(() => render(<ThemeConsumer />)).toThrow(
      "useTheme must be used inside ThemeProvider"
    );
  });
});
