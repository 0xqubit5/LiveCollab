import React from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import LanguageSelector from "./LanguageSelector";

vi.mock("framer-motion", () => ({
  AnimatePresence: ({ children }: { children: React.ReactNode }) => children,
  motion: {
    button: ({ children, onClick, className }: React.ComponentPropsWithoutRef<"button">) => (
      <button onClick={onClick} className={className}>
        {children}
      </button>
    ),
    div: ({ children, className }: React.ComponentPropsWithoutRef<"div">) => (
      <div className={className}>{children}</div>
    ),
  },
}));

describe("LanguageSelector", () => {
  it("renders the active language badge and name with menu initially closed", () => {
    render(<LanguageSelector language="python" setLanguage={vi.fn()} />);

    const trigger = screen.getByRole("button", { name: /PY\s*Python/i });
    expect(trigger).toBeInTheDocument();
    expect(screen.queryByText("Select Language")).not.toBeInTheDocument();
  });

  it("falls back to JavaScript when given an unknown language id", () => {
    render(<LanguageSelector language="rust" setLanguage={vi.fn()} />);

    expect(screen.getByRole("button", { name: /JS\s*JavaScript/i })).toBeInTheDocument();
  });

  it("toggles the dropdown menu with all supported languages", async () => {
    const user = userEvent.setup();
    render(<LanguageSelector language="javascript" setLanguage={vi.fn()} />);

    const trigger = screen.getByRole("button", { name: /JS\s*JavaScript/i });
    await user.click(trigger);

    expect(screen.getByText("Select Language")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /PY\s*Python/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /J\s*Java$/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /C\+\+\s*C\+\+/i })).toBeInTheDocument();

    await user.click(trigger);
    expect(screen.queryByText("Select Language")).not.toBeInTheDocument();
  });

  it("calls setLanguage and closes the menu when selecting another language", async () => {
    const user = userEvent.setup();
    const setLanguage = vi.fn();
    render(<LanguageSelector language="javascript" setLanguage={setLanguage} />);

    await user.click(screen.getByRole("button", { name: /JS\s*JavaScript/i }));
    await user.click(screen.getByRole("button", { name: /C\+\+\s*C\+\+/i }));

    expect(setLanguage).toHaveBeenCalledTimes(1);
    expect(setLanguage).toHaveBeenCalledWith("cpp");
    expect(screen.queryByText("Select Language")).not.toBeInTheDocument();
  });

  it("closes the menu without calling setLanguage when clicking the backdrop", async () => {
    const user = userEvent.setup();
    const setLanguage = vi.fn();
    render(<LanguageSelector language="java" setLanguage={setLanguage} />);

    const trigger = screen.getByRole("button", { name: /J\s*Java$/i });
    await user.click(trigger);
    expect(screen.getByText("Select Language")).toBeInTheDocument();

    const backdrop = trigger.nextElementSibling;
    expect(backdrop).not.toBeNull();
    await user.click(backdrop!);

    expect(setLanguage).not.toHaveBeenCalled();
    expect(screen.queryByText("Select Language")).not.toBeInTheDocument();
  });
});
