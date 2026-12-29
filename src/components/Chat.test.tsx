import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Chat from "@/components/Chat";

interface ChatMessage {
  sender: string;
  message: string;
  timestamp: string;
}

function createMockSocket() {
  const listeners = new Map<string, (msg: ChatMessage) => void>();

  return {
    on: vi.fn((event: string, handler: (msg: ChatMessage) => void) => {
      listeners.set(event, handler);
    }),
    off: vi.fn((event: string, handler: (msg: ChatMessage) => void) => {
      if (listeners.get(event) === handler) {
        listeners.delete(event);
      }
    }),
    emit: vi.fn(),
    trigger(event: string, payload: ChatMessage) {
      listeners.get(event)?.(payload);
    },
    getHandler(event: string) {
      return listeners.get(event);
    },
  };
}

describe("Chat", () => {
  it("renders the empty state with a disabled send button", () => {
    const socket = createMockSocket();
    render(<Chat roomId="room-1" socket={socket} userName="Alice" />);

    expect(screen.getByText("Room Chat")).toBeInTheDocument();
    expect(screen.getByText("No messages yet.")).toBeInTheDocument();
    expect(screen.getByText("Say hello! 👋")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Type a message…")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send message" })).toBeDisabled();
    expect(socket.on).toHaveBeenCalledWith("chat-message", expect.any(Function));
  });

  it("renders safely when socket is null", () => {
    render(<Chat roomId="room-1" socket={null} userName="Alice" />);

    expect(screen.getByText("Room Chat")).toBeInTheDocument();
    expect(screen.getByText("No messages yet.")).toBeInTheDocument();
  });

  it("sends a message when clicking the send button and clears the input", async () => {
    const user = userEvent.setup();
    const socket = createMockSocket();
    render(<Chat roomId="room-1" socket={socket} userName="Alice" />);

    const input = screen.getByPlaceholderText("Type a message…");
    const sendButton = screen.getByRole("button", { name: "Send message" });

    await user.type(input, "Hello team");
    expect(sendButton).toBeEnabled();

    await user.click(sendButton);

    expect(socket.emit).toHaveBeenCalledWith("chat-message", {
      roomId: "room-1",
      message: "Hello team",
      userName: "Alice",
    });
    expect(input).toHaveValue("");
    expect(sendButton).toBeDisabled();
  });

  it("sends a message on Enter and clears the input", async () => {
    const user = userEvent.setup();
    const socket = createMockSocket();
    render(<Chat roomId="room-1" socket={socket} userName="Alice" />);

    const input = screen.getByPlaceholderText("Type a message…");
    await user.type(input, "Ship it{Enter}");

    expect(socket.emit).toHaveBeenCalledWith("chat-message", {
      roomId: "room-1",
      message: "Ship it",
      userName: "Alice",
    });
    expect(input).toHaveValue("");
  });

  it("ignores blank and whitespace-only messages", async () => {
    const user = userEvent.setup();
    const socket = createMockSocket();
    render(<Chat roomId="room-1" socket={socket} userName="Alice" />);

    const input = screen.getByPlaceholderText("Type a message…");
    const sendButton = screen.getByRole("button", { name: "Send message" });

    await user.type(input, "   {Enter}");

    expect(sendButton).toBeDisabled();
    expect(socket.emit).not.toHaveBeenCalled();
  });

  it("unsubscribes from chat-message on unmount", () => {
    const socket = createMockSocket();
    const { unmount } = render(<Chat roomId="room-1" socket={socket} userName="Alice" />);

    const handler = socket.getHandler("chat-message");
    expect(handler).toBeTypeOf("function");

    unmount();

    expect(socket.off).toHaveBeenCalledWith("chat-message", handler);
  });

  describe("incoming messages", () => {
    let originalScrollIntoView: PropertyDescriptor | undefined;
    let scrollIntoViewMock: ReturnType<typeof vi.fn>;

    beforeEach(() => {
      vi.useFakeTimers();
      originalScrollIntoView = Object.getOwnPropertyDescriptor(
        HTMLElement.prototype,
        "scrollIntoView"
      );
      scrollIntoViewMock = vi.fn();
      Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
        configurable: true,
        value: scrollIntoViewMock,
      });
    });

    afterEach(() => {
      vi.clearAllTimers();
      vi.useRealTimers();
      if (originalScrollIntoView) {
        Object.defineProperty(HTMLElement.prototype, "scrollIntoView", originalScrollIntoView);
      } else {
        delete (HTMLElement.prototype as { scrollIntoView?: unknown }).scrollIntoView;
      }
    });

    it("renders messages from others and the current user in order and scrolls to bottom", () => {
      const socket = createMockSocket();
      render(<Chat roomId="room-1" socket={socket} userName="Alice" />);

      act(() => {
        socket.trigger("chat-message", {
          sender: "Bob",
          message: "Hello there",
          timestamp: "10:00",
        });
        socket.trigger("chat-message", {
          sender: "Alice",
          message: "Hi Bob!",
          timestamp: "10:01",
        });
      });

      expect(screen.queryByText("No messages yet.")).not.toBeInTheDocument();
      expect(screen.getByText("Bob")).toBeInTheDocument();
      expect(screen.getByText("10:00")).toBeInTheDocument();
      expect(screen.getByText("Alice")).toBeInTheDocument();
      expect(screen.getByText("10:01")).toBeInTheDocument();
      expect(
        screen.getAllByText(/Hello there|Hi Bob!/).map((el) => el.textContent)
      ).toEqual(["Hello there", "Hi Bob!"]);

      vi.advanceTimersByTime(100);
      expect(scrollIntoViewMock).toHaveBeenCalledWith({ behavior: "smooth" });
    });

    it("resubscribes when the socket prop changes", () => {
      const firstSocket = createMockSocket();
      const secondSocket = createMockSocket();
      const { rerender } = render(
        <Chat roomId="room-1" socket={firstSocket} userName="Alice" />
      );

      const firstHandler = firstSocket.getHandler("chat-message");
      expect(firstHandler).toBeTypeOf("function");

      rerender(<Chat roomId="room-1" socket={secondSocket} userName="Alice" />);

      expect(firstSocket.off).toHaveBeenCalledWith("chat-message", firstHandler);
      expect(secondSocket.on).toHaveBeenCalledWith("chat-message", expect.any(Function));

      act(() => {
        firstSocket.trigger("chat-message", {
          sender: "Bob",
          message: "Stale message",
          timestamp: "10:02",
        });
        secondSocket.trigger("chat-message", {
          sender: "Carol",
          message: "Fresh message",
          timestamp: "10:03",
        });
      });

      expect(screen.queryByText("Stale message")).not.toBeInTheDocument();
      expect(screen.getByText("Fresh message")).toBeInTheDocument();
      expect(screen.getByText("Carol")).toBeInTheDocument();
    });
  });
});
