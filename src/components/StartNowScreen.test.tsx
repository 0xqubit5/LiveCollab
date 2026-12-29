import React from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import StartNowScreen from "@/components/StartNowScreen";

const mockPush = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
}));

vi.mock("nanoid", () => ({
  nanoid: vi.fn(() => "abc1234567"),
}));

vi.mock("framer-motion", () => ({
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  motion: {
    div: ({
      children,
      ...props
    }: React.HTMLAttributes<HTMLDivElement> & Record<string, unknown>) => (
      <div
        onClick={props.onClick}
        role={props.role}
        aria-modal={props["aria-modal"] as boolean | undefined}
        aria-label={props["aria-label"] as string | undefined}
      >
        {children}
      </div>
    ),
  },
}));

import { nanoid } from "nanoid";

describe("StartNowScreen", () => {
  beforeEach(() => {
    document.body.style.overflow = "auto";
  });

  afterEach(() => {
    document.body.style.overflow = "";
  });

  it("does not render, lock scroll, or respond to Escape when closed", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();

    render(<StartNowScreen isOpen={false} onClose={onClose} />);

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(document.body.style.overflow).toBe("auto");

    await user.keyboard("{Escape}");
    expect(onClose).not.toHaveBeenCalled();
  });

  it("renders the options view and locks then restores body scroll", () => {
    const onClose = vi.fn();
    const { rerender } = render(<StartNowScreen isOpen={true} onClose={onClose} />);

    const dialog = screen.getByRole("dialog", { name: "Start collaborating" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(screen.getByRole("heading", { name: "Start Now" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /create a new room/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /join a room/i })).toBeInTheDocument();
    expect(document.body.style.overflow).toBe("hidden");

    rerender(<StartNowScreen isOpen={false} onClose={onClose} />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(document.body.style.overflow).toBe("auto");
  });

  it("restores body scroll on unmount while open", () => {
    const { unmount } = render(<StartNowScreen isOpen={true} onClose={vi.fn()} />);
    expect(document.body.style.overflow).toBe("hidden");

    unmount();
    expect(document.body.style.overflow).toBe("auto");
  });

  it("creates a room with nanoid(10), navigates, and enters a disabled loading state", async () => {
    const user = userEvent.setup();
    render(<StartNowScreen isOpen={true} onClose={vi.fn()} />);

    const createButton = screen.getByRole("button", { name: /create a new room/i });
    await user.click(createButton);

    expect(nanoid).toHaveBeenCalledTimes(1);
    expect(nanoid).toHaveBeenCalledWith(10);
    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith("/room/abc1234567");
    expect(createButton).toBeDisabled();
    expect(screen.getByText("Creating room…")).toBeInTheDocument();

    await user.click(createButton);
    expect(nanoid).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledTimes(1);
  });

  it("switches to the join view with a focused input and returns via Back", async () => {
    const user = userEvent.setup();
    render(<StartNowScreen isOpen={true} onClose={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: /join a room/i }));

    expect(screen.getByRole("heading", { name: "Join a Room" })).toBeInTheDocument();
    expect(screen.getByLabelText("Room Code")).toHaveFocus();

    await user.click(screen.getByRole("button", { name: "Join Room" }));
    expect(screen.getByRole("alert")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /back/i }));
    expect(screen.getByRole("heading", { name: "Start Now" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /join a room/i }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("trims a plain room code and navigates on submit", async () => {
    const user = userEvent.setup();
    render(<StartNowScreen isOpen={true} onClose={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: /join a room/i }));
    await user.type(screen.getByLabelText("Room Code"), "  team-42  ");
    await user.click(screen.getByRole("button", { name: "Join Room" }));

    expect(mockPush).toHaveBeenCalledWith("/room/team-42");
  });

  it("extracts the room ID from a full room URL with trailing slashes", async () => {
    const user = userEvent.setup();
    render(<StartNowScreen isOpen={true} onClose={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: /join a room/i }));
    await user.type(
      screen.getByLabelText("Room Code"),
      "https://livecollab.app/room/design-sync///",
    );
    await user.keyboard("{Enter}");

    expect(mockPush).toHaveBeenCalledWith("/room/design-sync");
  });

  it("shows an error for empty or whitespace input and clears it on typing", async () => {
    const user = userEvent.setup();
    render(<StartNowScreen isOpen={true} onClose={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: /join a room/i }));
    const input = screen.getByLabelText("Room Code");

    await user.type(input, "   ");
    await user.click(screen.getByRole("button", { name: "Join Room" }));

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Please enter a room code or paste a room link.",
    );
    expect(mockPush).not.toHaveBeenCalled();

    await user.type(input, "a");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows an error for slash-only input without navigating", async () => {
    const user = userEvent.setup();
    render(<StartNowScreen isOpen={true} onClose={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: /join a room/i }));
    await user.type(screen.getByLabelText("Room Code"), "///");
    await user.click(screen.getByRole("button", { name: "Join Room" }));

    expect(screen.getByRole("alert")).toHaveTextContent("Please enter a valid room code.");
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("closes on Close button click and resets view, input, and errors", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const { rerender } = render(<StartNowScreen isOpen={true} onClose={onClose} />);

    await user.click(screen.getByRole("button", { name: /join a room/i }));
    await user.type(screen.getByLabelText("Room Code"), "///");
    await user.click(screen.getByRole("button", { name: "Join Room" }));
    expect(screen.getByRole("alert")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledTimes(1);

    rerender(<StartNowScreen isOpen={false} onClose={onClose} />);
    rerender(<StartNowScreen isOpen={true} onClose={onClose} />);

    expect(screen.getByRole("heading", { name: "Start Now" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /join a room/i }));
    expect(screen.getByLabelText("Room Code")).toHaveValue("");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("resets the creating state when closed via the Close button", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<StartNowScreen isOpen={true} onClose={onClose} />);

    const createButton = screen.getByRole("button", { name: /create a new room/i });
    await user.click(createButton);
    expect(createButton).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: /create a new room/i })).toBeEnabled();
  });

  it("closes on backdrop click but not when clicking inside the dialog", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<StartNowScreen isOpen={true} onClose={onClose} />);

    await user.click(screen.getByRole("heading", { name: "Start Now" }));
    expect(onClose).not.toHaveBeenCalled();

    await user.click(screen.getByRole("dialog", { name: "Start collaborating" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("closes on Escape and removes the keydown listener when closed", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const { rerender } = render(<StartNowScreen isOpen={true} onClose={onClose} />);

    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);

    rerender(<StartNowScreen isOpen={false} onClose={onClose} />);
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
