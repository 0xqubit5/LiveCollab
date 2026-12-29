import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import ThemeSelector from "./ThemeSelector";

describe("ThemeSelector", () => {
  it("renders the active theme label", () => {
    render(<ThemeSelector theme="vs-light" setTheme={vi.fn()} />);

    expect(screen.getByRole("button", { name: "VS Light" })).toBeInTheDocument();
  });

  it("falls back to Dark for an unknown theme", () => {
    render(<ThemeSelector theme="unknown-theme" setTheme={vi.fn()} />);

    expect(screen.getByRole("button", { name: "Dark" })).toBeInTheDocument();
  });

  it("opens the menu with all theme options and closes on repeat trigger click", async () => {
    const user = userEvent.setup();
    render(<ThemeSelector theme="vs-dark" setTheme={vi.fn()} />);

    const trigger = screen.getByRole("button", { name: "Dark" });
    await user.click(trigger);

    expect(screen.getByText("Select Theme")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Dark" })).toHaveLength(2);
    expect(screen.getByRole("button", { name: "VS Light" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "High Contrast" })
    ).toBeInTheDocument();

    await user.click(trigger);

    await waitFor(() => {
      expect(screen.queryByText("Select Theme")).not.toBeInTheDocument();
    });
  });

  it("calls setTheme with the chosen id and closes the menu", async () => {
    const user = userEvent.setup();
    const setTheme = vi.fn();
    render(<ThemeSelector theme="vs-dark" setTheme={setTheme} />);

    await user.click(screen.getByRole("button", { name: "Dark" }));
    await user.click(screen.getByRole("button", { name: "High Contrast" }));

    expect(setTheme).toHaveBeenCalledTimes(1);
    expect(setTheme).toHaveBeenCalledWith("hc-black");
    await waitFor(() => {
      expect(screen.queryByText("Select Theme")).not.toBeInTheDocument();
    });
  });
});
