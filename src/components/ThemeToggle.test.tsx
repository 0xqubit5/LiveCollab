import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useTheme } from "./ThemeProvider";
import ThemeToggle from "./ThemeToggle";

vi.mock("./ThemeProvider", () => ({
  useTheme: vi.fn(),
}));

const mockedUseTheme = vi.mocked(useTheme);

describe("ThemeToggle", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("exposes dark mode accessible label and pressed state without text", () => {
    mockedUseTheme.mockReturnValue({ theme: "dark", toggleTheme: vi.fn() });

    render(<ThemeToggle />);

    const button = screen.getByRole("button", { name: "Switch to day mode" });
    expect(button).toHaveAttribute("aria-pressed", "false");
    expect(button).toHaveAttribute("title", "Switch to Day");
    expect(button).toHaveTextContent("");
  });

  it("exposes light mode accessible label and pressed state without text", () => {
    mockedUseTheme.mockReturnValue({ theme: "light", toggleTheme: vi.fn() });

    render(<ThemeToggle />);

    const button = screen.getByRole("button", { name: "Switch to night mode" });
    expect(button).toHaveAttribute("aria-pressed", "true");
    expect(button).toHaveAttribute("title", "Switch to Night");
    expect(button).toHaveTextContent("");
  });

  it("calls toggleTheme with the button center coordinates when clicked", async () => {
    const user = userEvent.setup();
    const toggleTheme = vi.fn();
    mockedUseTheme.mockReturnValue({ theme: "dark", toggleTheme });

    render(<ThemeToggle />);

    const button = screen.getByRole("button", { name: "Switch to day mode" });
    vi.spyOn(button, "getBoundingClientRect").mockReturnValue({
      x: 100,
      y: 20,
      left: 100,
      top: 20,
      width: 40,
      height: 36,
      right: 140,
      bottom: 56,
      toJSON: () => ({}),
    });

    await user.click(button);

    expect(toggleTheme).toHaveBeenCalledTimes(1);
    expect(toggleTheme).toHaveBeenCalledWith({ x: 120, y: 38 });
  });
});
