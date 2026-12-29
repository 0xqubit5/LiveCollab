import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Whiteboard from "@/components/Whiteboard";

type SocketHandler = (...args: unknown[]) => void;

function createMockSocket() {
  const listeners = new Map<string, SocketHandler>();
  return {
    on: vi.fn((event: string, handler: SocketHandler) => {
      listeners.set(event, handler);
    }),
    off: vi.fn((event: string, handler: SocketHandler) => {
      if (listeners.get(event) === handler) {
        listeners.delete(event);
      }
    }),
    emit: vi.fn(),
    trigger(event: string, payload?: unknown) {
      listeners.get(event)?.(payload);
    },
    getHandler(event: string) {
      return listeners.get(event);
    },
  };
}

function createMockContext() {
  const strokeAlphas: number[] = [];
  const ctx = {
    lineCap: "" as CanvasLineCap,
    lineJoin: "" as CanvasLineJoin,
    strokeStyle: "",
    fillStyle: "",
    lineWidth: 0,
    globalAlpha: 1,
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(() => {
      strokeAlphas.push(ctx.globalAlpha);
    }),
    arc: vi.fn(),
    fill: vi.fn(),
    clearRect: vi.fn(),
  };
  return { ctx, strokeAlphas };
}

function getColorSwatches(container: HTMLElement) {
  return Array.from(container.querySelectorAll<HTMLButtonElement>("button")).filter(
    (btn) => btn.style.backgroundColor !== ""
  );
}

describe("Whiteboard", () => {
  let ctx: ReturnType<typeof createMockContext>["ctx"];
  let strokeAlphas: number[];
  let socket: ReturnType<typeof createMockSocket>;

  beforeEach(() => {
    const mockCtx = createMockContext();
    ctx = mockCtx.ctx;
    strokeAlphas = mockCtx.strokeAlphas;
    socket = createMockSocket();

    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
      ctx as unknown as CanvasRenderingContext2D
    );
    vi.spyOn(HTMLCanvasElement.prototype, "getBoundingClientRect").mockReturnValue({
      x: 100,
      y: 50,
      left: 100,
      top: 50,
      right: 900,
      bottom: 650,
      width: 800,
      height: 600,
      toJSON: () => ({}),
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders canvas, toolbar controls, swatches, and brush slider for the default pen tool", () => {
    const { container } = render(<Whiteboard roomId="room-1" socket={socket} />);

    expect(container.querySelector("canvas")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Pen tool" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Highlighter tool" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Eraser tool" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Clear" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save Image" })).toBeInTheDocument();

    const slider = screen.getByRole("slider");
    expect(slider).toHaveValue("3");
    expect(slider).toHaveAttribute("min", "1");
    expect(slider).toHaveAttribute("max", "20");
    expect(getColorSwatches(container)).toHaveLength(9);
  });

  it("sizes canvas to its parent on mount and resize, then removes resize listener on unmount", () => {
    let width = 800;
    let height = 600;
    vi.spyOn(HTMLDivElement.prototype, "clientWidth", "get").mockImplementation(() => width);
    vi.spyOn(HTMLDivElement.prototype, "clientHeight", "get").mockImplementation(() => height);
    const addSpy = vi.spyOn(window, "addEventListener");
    const removeSpy = vi.spyOn(window, "removeEventListener");

    const { container, unmount } = render(<Whiteboard roomId="room-1" socket={socket} />);
    const canvas = container.querySelector("canvas")!;

    expect(canvas.width).toBe(800);
    expect(canvas.height).toBe(600);
    expect(ctx.lineCap).toBe("round");
    expect(ctx.lineJoin).toBe("round");

    width = 1024;
    height = 768;
    fireEvent(window, new Event("resize"));
    expect(canvas.width).toBe(1024);
    expect(canvas.height).toBe(768);

    const resizeHandler = addSpy.mock.calls.find(([event]) => event === "resize")?.[1];
    unmount();
    expect(removeSpy).toHaveBeenCalledWith("resize", resizeHandler);
  });

  it("toggles color swatches and brush slider visibility based on the active tool", async () => {
    const user = userEvent.setup();
    const { container } = render(<Whiteboard roomId="room-1" socket={socket} />);

    await user.click(screen.getByRole("button", { name: "Highlighter tool" }));
    expect(getColorSwatches(container)).toHaveLength(9);
    expect(screen.queryByRole("slider")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Eraser tool" }));
    expect(getColorSwatches(container)).toHaveLength(0);
    expect(screen.queryByRole("slider")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Pen tool" }));
    expect(getColorSwatches(container)).toHaveLength(9);
    expect(screen.getByRole("slider")).toBeInTheDocument();
  });

  it("draws chained pen strokes using canvas offsets, color, and brush size, and emits draw-line", async () => {
    const user = userEvent.setup();
    const { container } = render(<Whiteboard roomId="room-42" socket={socket} />);
    const canvas = container.querySelector("canvas")!;

    const redSwatch = getColorSwatches(container).find(
      (btn) => btn.style.backgroundColor === "rgb(239, 68, 68)"
    )!;
    await user.click(redSwatch);
    fireEvent.change(screen.getByRole("slider"), { target: { value: "8" } });

    fireEvent.mouseDown(canvas, { clientX: 110, clientY: 70 });
    expect(socket.emit).not.toHaveBeenCalled();

    fireEvent.mouseMove(canvas, { clientX: 140, clientY: 110 });
    fireEvent.mouseMove(canvas, { clientX: 170, clientY: 140 });

    expect(ctx.strokeStyle).toBe("#ef4444");
    expect(ctx.lineWidth).toBe(8);
    expect(ctx.moveTo).toHaveBeenNthCalledWith(1, 10, 20);
    expect(ctx.lineTo).toHaveBeenNthCalledWith(1, 40, 60);
    expect(ctx.moveTo).toHaveBeenNthCalledWith(2, 40, 60);
    expect(ctx.lineTo).toHaveBeenNthCalledWith(2, 70, 90);
    expect(strokeAlphas).toEqual([1, 1]);
    expect(socket.emit).toHaveBeenNthCalledWith(1, "draw-line", {
      roomId: "room-42",
      prevPoint: { x: 10, y: 20 },
      currentPoint: { x: 40, y: 60 },
      color: "#ef4444",
      width: 8,
    });
    expect(socket.emit).toHaveBeenNthCalledWith(2, "draw-line", {
      roomId: "room-42",
      prevPoint: { x: 40, y: 60 },
      currentPoint: { x: 70, y: 90 },
      color: "#ef4444",
      width: 8,
    });
  });

  it("ignores mouseMove when idle and stops drawing on mouseUp and mouseLeave", () => {
    const { container } = render(<Whiteboard roomId="room-1" socket={socket} />);
    const canvas = container.querySelector("canvas")!;

    fireEvent.mouseMove(canvas, { clientX: 120, clientY: 80 });
    expect(socket.emit).not.toHaveBeenCalled();

    fireEvent.mouseDown(canvas, { clientX: 110, clientY: 70 });
    fireEvent.mouseUp(canvas);
    fireEvent.mouseMove(canvas, { clientX: 140, clientY: 90 });
    expect(ctx.stroke).not.toHaveBeenCalled();
    expect(socket.emit).not.toHaveBeenCalled();

    fireEvent.mouseDown(canvas, { clientX: 110, clientY: 70 });
    fireEvent.mouseLeave(canvas);
    fireEvent.mouseMove(canvas, { clientX: 140, clientY: 90 });
    expect(ctx.stroke).not.toHaveBeenCalled();
    expect(socket.emit).not.toHaveBeenCalled();
  });

  it("uses highlighter opacity/width and eraser background color/width", async () => {
    const user = userEvent.setup();
    const { container } = render(<Whiteboard roomId="room-1" socket={socket} />);
    const canvas = container.querySelector("canvas")!;

    const greenSwatch = getColorSwatches(container).find(
      (btn) => btn.style.backgroundColor === "rgb(34, 197, 94)"
    )!;
    await user.click(greenSwatch);
    await user.click(screen.getByRole("button", { name: "Highlighter tool" }));

    fireEvent.mouseDown(canvas, { clientX: 100, clientY: 50 });
    fireEvent.mouseMove(canvas, { clientX: 120, clientY: 70 });
    fireEvent.mouseUp(canvas);

    expect(strokeAlphas[0]).toBe(0.5);
    expect(ctx.globalAlpha).toBe(1);
    expect(socket.emit).toHaveBeenLastCalledWith("draw-line", {
      roomId: "room-1",
      prevPoint: { x: 0, y: 0 },
      currentPoint: { x: 20, y: 20 },
      color: "#22c55e",
      width: 15,
    });

    await user.click(screen.getByRole("button", { name: "Eraser tool" }));
    fireEvent.mouseDown(canvas, { clientX: 105, clientY: 55 });
    fireEvent.mouseMove(canvas, { clientX: 125, clientY: 75 });

    expect(strokeAlphas[1]).toBe(1);
    expect(socket.emit).toHaveBeenLastCalledWith("draw-line", {
      roomId: "room-1",
      prevPoint: { x: 5, y: 5 },
      currentPoint: { x: 25, y: 25 },
      color: "#1e1e1e",
      width: 20,
    });
  });

  it("clears canvas and emits clear-board when clicking Clear", async () => {
    const user = userEvent.setup();
    const { container } = render(<Whiteboard roomId="room-9" socket={socket} />);
    const canvas = container.querySelector("canvas")!;
    canvas.width = 500;
    canvas.height = 400;

    await user.click(screen.getByRole("button", { name: "Clear" }));

    expect(socket.emit).toHaveBeenCalledWith("clear-board", { roomId: "room-9" });
    expect(ctx.clearRect).toHaveBeenCalledWith(0, 0, 500, 400);
  });

  it("downloads a PNG image when clicking Save Image", async () => {
    const user = userEvent.setup();
    const toDataUrlSpy = vi
      .spyOn(HTMLCanvasElement.prototype, "toDataURL")
      .mockReturnValue("data:image/png;base64,board");
    let downloaded: { download: string; href: string } | null = null;
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        downloaded = { download: this.download, href: this.href };
      });

    render(<Whiteboard roomId="room-1" socket={socket} />);
    await user.click(screen.getByRole("button", { name: "Save Image" }));

    expect(toDataUrlSpy).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(downloaded).not.toBeNull();
    expect(downloaded!.download).toMatch(/^LiveCollab-board-\d+\.png$/);
    expect(downloaded!.href).toBe("data:image/png;base64,board");
  });

  it("renders incoming draw-line and clear-board socket events and removes listeners on unmount", () => {
    const { container, unmount } = render(<Whiteboard roomId="room-1" socket={socket} />);
    const canvas = container.querySelector("canvas")!;
    canvas.width = 640;
    canvas.height = 480;

    const drawHandler = socket.getHandler("draw-line");
    const clearHandler = socket.getHandler("clear-board");
    expect(drawHandler).toBeTypeOf("function");
    expect(clearHandler).toBeTypeOf("function");

    socket.trigger("draw-line", {
      prevPoint: { x: 1, y: 2 },
      currentPoint: { x: 3, y: 4 },
      color: "#eab308",
      width: 15,
    });
    expect(strokeAlphas[0]).toBe(0.5);
    expect(ctx.globalAlpha).toBe(1);
    expect(ctx.moveTo).toHaveBeenCalledWith(1, 2);
    expect(ctx.lineTo).toHaveBeenCalledWith(3, 4);

    socket.trigger("draw-line", {
      prevPoint: { x: 5, y: 6 },
      currentPoint: { x: 7, y: 8 },
      color: "#1e1e1e",
      width: 20,
    });
    expect(strokeAlphas[1]).toBe(1);

    socket.trigger("draw-line", {
      prevPoint: null,
      currentPoint: { x: 30, y: 40 },
      color: "#3b82f6",
      width: 10,
    });
    expect(ctx.fillStyle).toBe("#3b82f6");
    expect(ctx.arc).toHaveBeenCalledWith(30, 40, 5, 0, Math.PI * 2);
    expect(ctx.fill).toHaveBeenCalledTimes(1);

    socket.trigger("clear-board");
    expect(ctx.clearRect).toHaveBeenCalledWith(0, 0, 640, 480);

    unmount();
    expect(socket.off).toHaveBeenCalledWith("draw-line", drawHandler);
    expect(socket.off).toHaveBeenCalledWith("clear-board", clearHandler);
  });

  it("renders and unmounts without errors when socket is null", () => {
    const { container, unmount } = render(<Whiteboard roomId="room-1" socket={null} />);
    expect(container.querySelector("canvas")).toBeInTheDocument();
    expect(() => unmount()).not.toThrow();
  });
});
