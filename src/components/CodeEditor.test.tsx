import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { OnMount } from "@monaco-editor/react";
import CodeEditor from "./CodeEditor";

interface MockEditorProps {
  height?: string;
  defaultLanguage?: string;
  language?: string;
  theme?: string;
  value?: string;
  onChange?: (value: string | undefined) => void;
  onMount?: OnMount;
  loading?: React.ReactNode;
  options?: Record<string, unknown>;
}

let latestEditorProps: MockEditorProps | null = null;

vi.mock("@monaco-editor/react", () => ({
  default: (props: MockEditorProps) => {
    latestEditorProps = props;
    return (
      <textarea
        aria-label="Code editor"
        value={props.value ?? ""}
        onChange={(e) => props.onChange?.(e.target.value)}
      />
    );
  },
}));

type CursorHandler = (e: { position: { lineNumber: number; column: number } }) => void;
type SelectionHandler = (e: {
  selection: {
    startLineNumber: number;
    startColumn: number;
    endLineNumber: number;
    endColumn: number;
  };
}) => void;
type SocketHandler = (payload: unknown) => void;

function createMonacoMocks() {
  let cursorListener: CursorHandler | null = null;
  let selectionListener: SelectionHandler | null = null;

  const cursorDisposable = { dispose: vi.fn() };
  const selectionDisposable = { dispose: vi.fn() };

  const editor = {
    updateOptions: vi.fn(),
    deltaDecorations: vi.fn((_old: string[], next: unknown[]) =>
      next.map((_, i) => `dec-${editor.deltaDecorations.mock.calls.length}-${i}`)
    ),
    onDidChangeCursorPosition: vi.fn((cb: CursorHandler) => {
      cursorListener = cb;
      return cursorDisposable;
    }),
    onDidChangeCursorSelection: vi.fn((cb: SelectionHandler) => {
      selectionListener = cb;
      return selectionDisposable;
    }),
  };

  class MockRange {
    constructor(
      public startLineNumber: number,
      public startColumn: number,
      public endLineNumber: number,
      public endColumn: number
    ) {}
  }

  const monaco = {
    Range: MockRange,
    editor: {
      remeasureFonts: vi.fn(),
      TrackedRangeStickiness: { NeverGrowsWhenTypingAtEdges: 1 },
    },
  };

  return {
    editor,
    monaco,
    cursorDisposable,
    selectionDisposable,
    emitLocalCursor: (lineNumber: number, column: number) =>
      cursorListener?.({ position: { lineNumber, column } }),
    emitLocalSelection: (
      startLineNumber: number,
      startColumn: number,
      endLineNumber: number,
      endColumn: number
    ) =>
      selectionListener?.({
        selection: { startLineNumber, startColumn, endLineNumber, endColumn },
      }),
  };
}

function createSocketMock() {
  const handlers = new Map<string, SocketHandler>();
  return {
    emit: vi.fn(),
    on: vi.fn((event: string, handler: SocketHandler) => {
      handlers.set(event, handler);
    }),
    off: vi.fn((event: string, handler: SocketHandler) => {
      if (handlers.get(event) === handler) {
        handlers.delete(event);
      }
    }),
    trigger: (event: string, payload: unknown) => {
      handlers.get(event)?.(payload);
    },
  };
}

const originalFontsDescriptor = Object.getOwnPropertyDescriptor(document, "fonts");

describe("CodeEditor", () => {
  beforeEach(() => {
    latestEditorProps = null;
  });

  afterEach(() => {
    document.querySelectorAll('style[id^="cursor-style-"]').forEach((el) => el.remove());
    document.documentElement.style.removeProperty("--font-geist-mono");
    if (originalFontsDescriptor) {
      Object.defineProperty(document, "fonts", originalFontsDescriptor);
    } else {
      Reflect.deleteProperty(document, "fonts");
    }
  });

  it("passes default props, editor options, and loading fallback", () => {
    render(<CodeEditor value="const a = 1;" />);

    expect(latestEditorProps?.defaultLanguage).toBe("javascript");
    expect(latestEditorProps?.language).toBe("javascript");
    expect(latestEditorProps?.theme).toBe("vs-dark");
    expect(latestEditorProps?.options).toMatchObject({
      minimap: { enabled: false },
      fontSize: 14,
      lineNumbers: "on",
      scrollBeyondLastLine: false,
      automaticLayout: true,
      padding: { top: 16, bottom: 16 },
      cursorBlinking: "smooth",
      cursorSmoothCaretAnimation: "on",
    });

    render(<>{latestEditorProps?.loading}</>);
    expect(screen.getByText("Loading Editor…")).toBeInTheDocument();
  });

  it("forwards custom language, theme, value, and onChange updates", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(
      <CodeEditor value="hi" language="python" theme="vs-light" onChange={onChange} />
    );

    expect(latestEditorProps?.defaultLanguage).toBe("python");
    expect(latestEditorProps?.language).toBe("python");
    expect(latestEditorProps?.theme).toBe("vs-light");

    const editorInput = screen.getByRole("textbox", { name: "Code editor" });
    expect(editorInput).toHaveValue("hi");

    await user.type(editorInput, "!");
    expect(onChange).toHaveBeenCalledWith("hi!");
  });

  it("calls consumer onMount and skips font override when CSS variable is empty", () => {
    const onMount = vi.fn();
    const { editor, monaco } = createMonacoMocks();

    render(<CodeEditor value="" onMount={onMount} />);
    latestEditorProps?.onMount?.(editor as never, monaco as never);

    expect(onMount).toHaveBeenCalledWith(editor, monaco);
    expect(editor.updateOptions).not.toHaveBeenCalled();
  });

  it("applies resolved --font-geist-mono and remeasures fonts when ready", async () => {
    document.documentElement.style.setProperty("--font-geist-mono", "Geist Mono");
    Object.defineProperty(document, "fonts", {
      configurable: true,
      value: { ready: Promise.resolve() },
    });
    const { editor, monaco } = createMonacoMocks();

    render(<CodeEditor value="" />);
    latestEditorProps?.onMount?.(editor as never, monaco as never);

    expect(editor.updateOptions).toHaveBeenCalledWith({
      fontFamily: "Geist Mono, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
    });
    await waitFor(() => {
      expect(monaco.editor.remeasureFonts).toHaveBeenCalledTimes(1);
    });
  });

  it("skips socket cursor sync when socket or roomId is missing", () => {
    const socket = createSocketMock();
    const { editor, monaco } = createMonacoMocks();

    const { rerender } = render(<CodeEditor value="" socket={socket} />);
    latestEditorProps?.onMount?.(editor as never, monaco as never);
    expect(editor.onDidChangeCursorPosition).not.toHaveBeenCalled();
    expect(socket.on).not.toHaveBeenCalled();

    rerender(<CodeEditor value="" roomId="room-1" />);
    latestEditorProps?.onMount?.(editor as never, monaco as never);
    expect(editor.onDidChangeCursorSelection).not.toHaveBeenCalled();
  });

  it("emits local cursor and selection updates with roomId", () => {
    const socket = createSocketMock();
    const { editor, monaco, emitLocalCursor, emitLocalSelection } = createMonacoMocks();

    render(<CodeEditor value="" socket={socket} roomId="room-42" />);
    latestEditorProps?.onMount?.(editor as never, monaco as never);

    emitLocalCursor(3, 7);
    expect(socket.emit).toHaveBeenCalledWith("cursor-move", {
      roomId: "room-42",
      position: { lineNumber: 3, column: 7 },
    });

    emitLocalSelection(1, 2, 4, 8);
    expect(socket.emit).toHaveBeenCalledWith("selection-change", {
      roomId: "room-42",
      selection: {
        startLineNumber: 1,
        startColumn: 2,
        endLineNumber: 4,
        endColumn: 8,
      },
    });
  });

  it("updates remote cursor decorations and injects user style once", () => {
    const socket = createSocketMock();
    const { editor, monaco } = createMonacoMocks();

    render(<CodeEditor value="" socket={socket} roomId="room-1" />);
    latestEditorProps?.onMount?.(editor as never, monaco as never);

    socket.trigger("cursor-move", {
      userId: "u1",
      userName: "Alice",
      userColor: "#3b82f6",
      position: { lineNumber: 2, column: 5 },
    });

    expect(editor.deltaDecorations).toHaveBeenNthCalledWith(1, [], [
      {
        range: new monaco.Range(2, 5, 2, 5),
        options: {
          className: "remote-cursor-u1",
          beforeContentClassName: "remote-cursor-label-u1",
          stickiness: 1,
        },
      },
    ]);

    const styleEl = document.getElementById("cursor-style-u1");
    expect(styleEl?.innerHTML).toContain("border-left: 2px solid #3b82f6;");
    expect(styleEl?.innerHTML).toContain('content: "Alice";');
    expect(styleEl?.innerHTML).toContain("rgba(59, 130, 246, 0.3)");

    socket.trigger("cursor-move", {
      userId: "u1",
      userName: "Alice",
      userColor: "#3b82f6",
      position: { lineNumber: 6, column: 1 },
    });

    expect(editor.deltaDecorations).toHaveBeenNthCalledWith(2, ["dec-1-0"], [
      {
        range: new monaco.Range(6, 1, 6, 1),
        options: {
          className: "remote-cursor-u1",
          beforeContentClassName: "remote-cursor-label-u1",
          stickiness: 1,
        },
      },
    ]);
    expect(document.querySelectorAll("#cursor-style-u1")).toHaveLength(1);
  });

  it("updates remote selection decorations and applies fallback style defaults", () => {
    const socket = createSocketMock();
    const { editor, monaco } = createMonacoMocks();

    render(<CodeEditor value="" socket={socket} roomId="room-1" />);
    latestEditorProps?.onMount?.(editor as never, monaco as never);

    socket.trigger("selection-change", {
      userId: "u2",
      selection: {
        startLineNumber: 1,
        startColumn: 1,
        endLineNumber: 2,
        endColumn: 4,
      },
    });

    expect(editor.deltaDecorations).toHaveBeenNthCalledWith(1, [], [
      {
        range: new monaco.Range(1, 1, 2, 4),
        options: {
          className: "remote-selection-u2",
          stickiness: 1,
        },
      },
    ]);

    const styleEl = document.getElementById("cursor-style-u2");
    expect(styleEl?.innerHTML).toContain("border-left: 2px solid #10b981;");
    expect(styleEl?.innerHTML).toContain('content: "Anonymous";');
    expect(styleEl?.innerHTML).toContain("rgba(16, 185, 129, 0.3)");

    socket.trigger("selection-change", {
      userId: "u2",
      selection: {
        startLineNumber: 3,
        startColumn: 1,
        endLineNumber: 3,
        endColumn: 9,
      },
    });

    expect(editor.deltaDecorations).toHaveBeenNthCalledWith(2, ["dec-1-0"], [
      {
        range: new monaco.Range(3, 1, 3, 9),
        options: {
          className: "remote-selection-u2",
          stickiness: 1,
        },
      },
    ]);
  });

  it("uses userName from selection-change payload when provided", () => {
    const socket = createSocketMock();
    const { editor, monaco } = createMonacoMocks();

    render(<CodeEditor value="" socket={socket} roomId="room-1" />);
    latestEditorProps?.onMount?.(editor as never, monaco as never);

    socket.trigger("selection-change", {
      userId: "u3",
      userName: "Bob",
      userColor: "#ef4444",
      selection: {
        startLineNumber: 1,
        startColumn: 1,
        endLineNumber: 1,
        endColumn: 5,
      },
    });

    const styleEl = document.getElementById("cursor-style-u3");
    expect(styleEl?.textContent).toContain('content: "Bob";');
    expect(styleEl?.textContent).toContain("border-left: 2px solid #ef4444;");
  });

  it("sanitizes injected cursor identifiers, colors, and names", () => {
    const socket = createSocketMock();
    const { editor, monaco } = createMonacoMocks();

    render(<CodeEditor value="" socket={socket} roomId="room-1" />);
    latestEditorProps?.onMount?.(editor as never, monaco as never);

    socket.trigger("cursor-move", {
      userId: "u;bad}id",
      userName: 'Eve"\\\nHack',
      userColor: "red;background:url(x)",
      position: { lineNumber: 1, column: 1 },
    });

    const styleEl = document.getElementById("cursor-style-ubadid");
    expect(styleEl).not.toBeNull();
    expect(styleEl?.textContent).toContain(".remote-cursor-ubadid");
    expect(styleEl?.textContent).toContain("border-left: 2px solid #10b981;");
    expect(styleEl?.textContent).toContain("rgba(16, 185, 129, 0.3)");
    expect(styleEl?.textContent).toContain('content: "Eve\\"\\\\ Hack";');
    expect(styleEl?.textContent).not.toContain("url(x)");
  });

  it("cleans up disposables, socket listeners, injected styles, and pending font remeasure on unmount", async () => {
    document.documentElement.style.setProperty("--font-geist-mono", "Geist Mono");
    let resolveFonts!: () => void;
    Object.defineProperty(document, "fonts", {
      configurable: true,
      value: {
        ready: new Promise<void>((resolve) => {
          resolveFonts = resolve;
        }),
      },
    });

    const socket = createSocketMock();
    const { editor, monaco, cursorDisposable, selectionDisposable } = createMonacoMocks();

    const { unmount } = render(<CodeEditor value="" socket={socket} roomId="room-1" />);
    latestEditorProps?.onMount?.(editor as never, monaco as never);

    socket.trigger("cursor-move", {
      userId: "u9",
      userName: "Dana",
      userColor: "#3b82f6",
      position: { lineNumber: 2, column: 3 },
    });
    expect(document.getElementById("cursor-style-u9")).not.toBeNull();

    unmount();

    expect(cursorDisposable.dispose).toHaveBeenCalledTimes(1);
    expect(selectionDisposable.dispose).toHaveBeenCalledTimes(1);
    expect(socket.off).toHaveBeenCalledWith("cursor-move", expect.any(Function));
    expect(socket.off).toHaveBeenCalledWith("selection-change", expect.any(Function));
    expect(document.getElementById("cursor-style-u9")).toBeNull();

    resolveFonts();
    await Promise.resolve();
    await Promise.resolve();
    expect(monaco.editor.remeasureFonts).not.toHaveBeenCalled();
  });
});
