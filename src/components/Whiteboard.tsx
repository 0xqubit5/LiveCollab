import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Trash2, Eraser, PenTool, Highlighter, Download } from 'lucide-react';
import { cn } from '../lib/utils';

interface Point {
    x: number;
    y: number;
}

interface DrawProps {
    prevPoint: Point | null;
    currentPoint: Point;
    color: string;
    width: number;
}

interface DrawLineEvent extends DrawProps {
    roomId: string;
}

interface WhiteboardSocket {
    on(event: 'draw-line', listener: (payload: DrawProps) => void): unknown;
    on(event: 'clear-board', listener: () => void): unknown;
    off(event: 'draw-line', listener: (payload: DrawProps) => void): unknown;
    off(event: 'clear-board', listener: () => void): unknown;
    emit(event: 'draw-line', payload: DrawLineEvent): unknown;
    emit(event: 'clear-board', payload: { roomId: string }): unknown;
}

interface WhiteboardProps {
    roomId: string;
    socket: WhiteboardSocket | null;
}

// Curated Palette
const COLORS = [
    '#ffffff', // White
    '#ef4444', // Red
    '#f97316', // Orange
    '#eab308', // Yellow
    '#22c55e', // Green
    '#06b6d4', // Cyan
    '#3b82f6', // Blue
    '#a855f7', // Purple
    '#ec4899', // Pink
] as const;

const drawSegment = (
    ctx: CanvasRenderingContext2D,
    { prevPoint, currentPoint, color, width }: DrawProps,
    isHighlighter?: boolean
) => {
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.globalAlpha = (isHighlighter ?? (width > 10 && color !== '#1e1e1e')) ? 0.5 : 1.0;

    if (prevPoint) {
        ctx.moveTo(prevPoint.x, prevPoint.y);
        ctx.lineTo(currentPoint.x, currentPoint.y);
        ctx.stroke();
    } else {
        ctx.fillStyle = color;
        ctx.arc(currentPoint.x, currentPoint.y, width / 2, 0, Math.PI * 2);
        ctx.fill();
    }

    ctx.globalAlpha = 1.0; // Reset
};

export default function Whiteboard({ roomId, socket }: WhiteboardProps) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const ctxRef = useRef<CanvasRenderingContext2D | null>(null);
    const rectRef = useRef<DOMRect | null>(null);
    const isDrawingRef = useRef(false);

    // Tools: 'pen', 'highlighter', 'eraser'
    const [tool, setTool] = useState<'pen' | 'highlighter' | 'eraser'>('pen');
    const [color, setColor] = useState<string>('#ffffff');
    const [lineWidth, setLineWidth] = useState(3);
    const prevPoint = useRef<Point | null>(null);

    // Dynamic sizing
    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctxRef.current = ctx;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        const updateRect = () => {
            rectRef.current = canvas.getBoundingClientRect();
        };

        const resize = () => {
            const parent = canvas.parentElement;
            if (parent) {
                const nextWidth = parent.clientWidth;
                const nextHeight = parent.clientHeight;
                if (canvas.width !== nextWidth || canvas.height !== nextHeight) {
                    canvas.width = nextWidth;
                    canvas.height = nextHeight;
                    ctx.lineCap = 'round';
                    ctx.lineJoin = 'round';
                }
            }
            updateRect();
        };

        resize();
        window.addEventListener('resize', resize);
        window.addEventListener('scroll', updateRect, true);

        return () => {
            window.removeEventListener('resize', resize);
            window.removeEventListener('scroll', updateRect, true);
        };
    }, []);

    // Socket Events
    useEffect(() => {
        if (!socket) return;

        const handleDrawLine = (payload: DrawProps) => {
            const ctx = ctxRef.current ?? canvasRef.current?.getContext('2d') ?? null;
            if (!ctx) return;
            drawSegment(ctx, payload);
        };

        const handleClear = () => {
            const canvas = canvasRef.current;
            if (!canvas) return;
            const ctx = ctxRef.current ?? canvas.getContext('2d');
            if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
        };

        socket.on('draw-line', handleDrawLine);
        socket.on('clear-board', handleClear);

        return () => {
            socket.off('draw-line', handleDrawLine);
            socket.off('clear-board', handleClear);
        };
    }, [socket]);

    const computePointInCanvas = (e: React.MouseEvent<HTMLCanvasElement>) => {
        const canvas = canvasRef.current;
        if (!canvas) return null;
        const rect = rectRef.current ?? canvas.getBoundingClientRect();
        rectRef.current = rect;
        return {
            x: e.clientX - rect.left,
            y: e.clientY - rect.top
        };
    };

    const startDrawing = (e: React.MouseEvent<HTMLCanvasElement>) => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        rectRef.current = canvas.getBoundingClientRect();
        isDrawingRef.current = true;
        prevPoint.current = computePointInCanvas(e);
    };

    const draw = (e: React.MouseEvent<HTMLCanvasElement>) => {
        if (!isDrawingRef.current) return;

        const currentPoint = computePointInCanvas(e);
        if (!currentPoint || !prevPoint.current) return;

        const ctx = ctxRef.current ?? canvasRef.current?.getContext('2d') ?? null;
        if (!ctx) return;

        let drawColor = color;
        let drawWidth = lineWidth;
        let isHighlighter = false;

        if (tool === 'eraser') {
            drawColor = '#1e1e1e'; // Match background
            drawWidth = 20;
        } else if (tool === 'highlighter') {
            drawWidth = 15;
            isHighlighter = true;
        }

        drawSegment(
            ctx,
            {
                prevPoint: prevPoint.current,
                currentPoint,
                color: drawColor,
                width: drawWidth,
            },
            isHighlighter
        );

        // Emit
        socket?.emit('draw-line', {
            roomId,
            prevPoint: prevPoint.current,
            currentPoint,
            color: drawColor,
            width: drawWidth
        });

        prevPoint.current = currentPoint;
    };

    const stopDrawing = () => {
        isDrawingRef.current = false;
        prevPoint.current = null;
    };

    const clearBoard = () => {
        socket?.emit('clear-board', { roomId });
        const canvas = canvasRef.current;
        if (canvas) {
            const ctx = ctxRef.current ?? canvas.getContext('2d');
            ctx?.clearRect(0, 0, canvas.width, canvas.height);
        }
    };

    const downloadBoard = () => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const link = document.createElement('a');
        link.download = `LiveCollab-board-${Date.now()}.png`;
        link.href = canvas.toDataURL();
        link.click();
    };

    return (
        <div className="relative w-full h-full bg-[#1e1e1e] overflow-hidden cursor-crosshair">
            {/* Dot Grid Background */}
            <div className="absolute inset-0 z-0 opacity-[0.1]"
                style={{
                    backgroundImage: 'radial-gradient(#888 1px, transparent 1px)',
                    backgroundSize: '20px 20px'
                }}
            />

            <canvas
                ref={canvasRef}
                onMouseDown={startDrawing}
                onMouseMove={draw}
                onMouseUp={stopDrawing}
                onMouseLeave={stopDrawing}
                className="absolute inset-0 z-10"
            />

            {/* Floating Dock */}
            <motion.div
                initial={{ opacity: 0, y: 50, scale: 0.9 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                className="absolute bottom-6 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-4"
            >
                {/* Tools & Colors Container */}
                <div className="flex flex-col items-center gap-2 p-2 rounded-3xl bg-zinc-900/80 backdrop-blur-xl border border-white/10 shadow-2xl shadow-black/50">

                    {/* Tool Switcher */}
                    <div className="flex items-center gap-1 p-1 bg-black/20 rounded-2xl mb-2">
                        <button
                            type="button"
                            onClick={() => setTool('pen')}
                            aria-label="Pen tool"
                            className={cn(
                                "p-3 rounded-xl transition-all duration-200 relative",
                                tool === 'pen' ? "bg-indigo-600 text-white shadow-lg shadow-indigo-500/30" : "text-zinc-500 hover:text-white"
                            )}
                        >
                            <PenTool className="w-5 h-5" aria-hidden="true" />
                            {tool === 'pen' && <motion.div layoutId="active-tool" className="absolute inset-0 border-2 border-white/20 rounded-xl" />}
                        </button>
                        <button
                            type="button"
                            onClick={() => setTool('highlighter')}
                            aria-label="Highlighter tool"
                            className={cn(
                                "p-3 rounded-xl transition-all duration-200 relative",
                                tool === 'highlighter' ? "bg-pink-600 text-white shadow-lg shadow-pink-500/30" : "text-zinc-500 hover:text-white"
                            )}
                        >
                            <Highlighter className="w-5 h-5" aria-hidden="true" />
                        </button>
                        <button
                            type="button"
                            onClick={() => setTool('eraser')}
                            aria-label="Eraser tool"
                            className={cn(
                                "p-3 rounded-xl transition-all duration-200 relative",
                                tool === 'eraser' ? "bg-zinc-700 text-zinc-100 shadow-lg" : "text-zinc-500 hover:text-white"
                            )}
                        >
                            <Eraser className="w-5 h-5" aria-hidden="true" />
                        </button>
                    </div>

                    {/* Color Swatches (Only for pen/highlighter) */}
                    {(tool === 'pen' || tool === 'highlighter') && (
                        <div className="flex items-center gap-2 px-2 py-1 overflow-x-auto max-w-xs custom-scrollbar">
                            {COLORS.map((c) => (
                                <motion.button
                                    key={c}
                                    onClick={() => setColor(c)}
                                    whileHover={{ scale: 1.2 }}
                                    whileTap={{ scale: 0.9 }}
                                    className={cn(
                                        "w-6 h-6 rounded-full border-2 transition-all flex-none shadow-sm",
                                        color === c ? "border-white scale-110 shadow-md ring-2 ring-white/20" : "border-transparent opacity-80 hover:opacity-100"
                                    )}
                                    style={{ backgroundColor: c }}
                                />
                            ))}
                        </div>
                    )}

                    {/* Brush Size (Only for Pen) */}
                    {tool === 'pen' && (
                        <div className="w-full px-4 py-2 flex items-center justify-between border-t border-white/5 pt-3 mt-1">
                            <div className="flex items-center gap-3 w-full">
                                <span className="text-[10px] text-zinc-500 font-bold uppercase tracking-widest">Size</span>
                                <input
                                    type="range"
                                    min="1"
                                    max="20"
                                    value={lineWidth}
                                    onChange={(e) => setLineWidth(Number(e.target.value))}
                                    className="w-full h-1 bg-zinc-700 rounded-full appearance-none cursor-pointer accent-indigo-500"
                                />
                            </div>
                        </div>
                    )}

                </div>

                {/* Bottom Actions */}
                <div className="flex items-center gap-3">
                    <motion.button
                        onClick={clearBoard}
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.95 }}
                        className="flex items-center gap-2 px-4 py-2 rounded-full bg-red-500/10 hover:bg-red-500/20 text-red-500 border border-red-500/20 text-xs font-bold transition-colors backdrop-blur-md"
                    >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        Clear
                    </motion.button>

                    <motion.button
                        onClick={downloadBoard}
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.95 }}
                        className="flex items-center gap-2 px-4 py-2 rounded-full bg-black/40 hover:bg-black/60 text-zinc-300 border border-white/10 text-xs font-bold transition-colors backdrop-blur-md"
                    >
                        <Download className="w-3.5 h-3.5" aria-hidden="true" />
                        Save Image
                    </motion.button>
                </div>

            </motion.div>
        </div>
    );
}
