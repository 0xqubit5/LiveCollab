"use client";

import React, { useCallback, useEffect, useRef } from 'react';
import Editor, { OnMount } from '@monaco-editor/react';
import { Loader2 } from 'lucide-react';

type MonacoEditorInstance = Parameters<OnMount>[0];
type MonacoInstance = Parameters<OnMount>[1];

export interface CodeEditorSocket {
    emit: (event: string, payload: unknown) => unknown;
    on: (event: string, handler: (payload: unknown) => void) => unknown;
    off?: (event: string, handler: (payload: unknown) => void) => unknown;
}

interface CursorPosition {
    lineNumber: number;
    column: number;
}

interface SelectionRange {
    startLineNumber: number;
    startColumn: number;
    endLineNumber: number;
    endColumn: number;
}

interface CursorMovePayload {
    userId: string;
    userName?: string;
    userColor?: string;
    position: CursorPosition;
}

interface SelectionChangePayload {
    userId: string;
    userName?: string;
    userColor?: string;
    selection: SelectionRange;
}

interface CodeEditorProps {
    language?: string;
    theme?: string;
    value: string;
    onChange?: (value: string | undefined) => void;
    onMount?: OnMount;
    socket?: CodeEditorSocket | null;
    roomId?: string;
}

const DEFAULT_CURSOR_COLOR = '#10b981';
const HEX_6_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;
const HEX_3_COLOR_REGEX = /^#[0-9a-fA-F]{3}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

function isCursorMovePayload(value: unknown): value is CursorMovePayload {
    if (!isRecord(value) || typeof value.userId !== 'string' || !isRecord(value.position)) {
        return false;
    }
    return (
        typeof value.position.lineNumber === 'number' &&
        typeof value.position.column === 'number'
    );
}

function isSelectionChangePayload(value: unknown): value is SelectionChangePayload {
    if (!isRecord(value) || typeof value.userId !== 'string' || !isRecord(value.selection)) {
        return false;
    }
    return (
        typeof value.selection.startLineNumber === 'number' &&
        typeof value.selection.startColumn === 'number' &&
        typeof value.selection.endLineNumber === 'number' &&
        typeof value.selection.endColumn === 'number'
    );
}

function sanitizeCssIdentifier(rawId: string): string {
    return rawId.replace(/[^a-zA-Z0-9_-]/g, '') || 'user';
}

function escapeCssString(value: string): string {
    return value
        .replace(/\\/g, '\\\\')
        .replace(/"/g, '\\"')
        .replace(/\r\n|\r|\n/g, ' ');
}

function sanitizeHexColor(color: string): string {
    return HEX_6_COLOR_REGEX.test(color) ? color : DEFAULT_CURSOR_COLOR;
}

function hexToRgba(hex: string, alpha: number): string {
    let normalized = DEFAULT_CURSOR_COLOR;
    if (HEX_6_COLOR_REGEX.test(hex)) {
        normalized = hex;
    } else if (HEX_3_COLOR_REGEX.test(hex)) {
        const [, r, g, b] = hex;
        normalized = `#${r}${r}${g}${g}${b}${b}`;
    }
    const r = parseInt(normalized.slice(1, 3), 16);
    const g = parseInt(normalized.slice(3, 5), 16);
    const b = parseInt(normalized.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function injectUserStyles(userId: string, color: string, name: string): string | null {
    const safeUserId = sanitizeCssIdentifier(userId);
    const styleId = `cursor-style-${safeUserId}`;
    if (document.getElementById(styleId)) {
        return null;
    }

    const safeColor = sanitizeHexColor(color);
    const safeName = escapeCssString(name);
    const rgbaColor = hexToRgba(safeColor, 0.3);
    const style = document.createElement('style');
    style.id = styleId;
    style.textContent = `
        .remote-cursor-${safeUserId} {
            border-left: 2px solid ${safeColor};
            height: 20px !important;
        }
        .remote-cursor-label-${safeUserId}::before {
            content: "${safeName}";
            position: absolute;
            top: -20px;
            left: 0;
            background: ${safeColor};
            color: white;
            font-family: var(--font-sans);
            font-size: 10px;
            line-height: 1.2;
            padding: 2px 4px;
            border-radius: var(--radius-sm);
            pointer-events: none;
            white-space: nowrap;
            z-index: 100;
        }
        .remote-selection-${safeUserId} {
            background-color: ${rgbaColor};
        }
    `;
    document.head.appendChild(style);
    return styleId;
}

const CodeEditor: React.FC<CodeEditorProps> = ({
    language = 'javascript',
    theme = 'vs-dark',
    value,
    onChange,
    onMount,
    socket,
    roomId,
}) => {
    const editorRef = useRef<{ editor: MonacoEditorInstance; monaco: MonacoInstance } | null>(null);
    const cleanupSyncRef = useRef<(() => void) | null>(null);
    const fontsCancelledRef = useRef(false);

    const attachCursorSync = useCallback(
        (
            editor: MonacoEditorInstance,
            monaco: MonacoInstance,
            activeSocket: CodeEditorSocket | null | undefined,
            activeRoomId: string | undefined
        ) => {
            cleanupSyncRef.current?.();
            cleanupSyncRef.current = null;

            if (!activeSocket || !activeRoomId) {
                return;
            }

            const remoteCursors = new Map<string, string[]>();
            const remoteSelections = new Map<string, string[]>();
            const injectedStyleIds = new Set<string>();

            const cursorDisposable = editor.onDidChangeCursorPosition((e) => {
                activeSocket.emit('cursor-move', {
                    roomId: activeRoomId,
                    position: {
                        lineNumber: e.position.lineNumber,
                        column: e.position.column,
                    },
                });
            });

            const selectionDisposable = editor.onDidChangeCursorSelection((e) => {
                activeSocket.emit('selection-change', {
                    roomId: activeRoomId,
                    selection: {
                        startLineNumber: e.selection.startLineNumber,
                        startColumn: e.selection.startColumn,
                        endLineNumber: e.selection.endLineNumber,
                        endColumn: e.selection.endColumn,
                    },
                });
            });

            const handleCursorMove = (payload: unknown) => {
                if (!isCursorMovePayload(payload)) return;
                const { userId, userName, userColor, position } = payload;
                const safeUserId = sanitizeCssIdentifier(userId);
                const currentDecorations = remoteCursors.get(safeUserId) || [];

                const newDecorations = editor.deltaDecorations(currentDecorations, [
                    {
                        range: new monaco.Range(
                            position.lineNumber,
                            position.column,
                            position.lineNumber,
                            position.column
                        ),
                        options: {
                            className: `remote-cursor-${safeUserId}`,
                            beforeContentClassName: `remote-cursor-label-${safeUserId}`,
                            stickiness: monaco.editor.TrackedRangeStickiness.NeverGrowsWhenTypingAtEdges,
                        },
                    },
                ]);
                remoteCursors.set(safeUserId, newDecorations);

                const createdId = injectUserStyles(
                    safeUserId,
                    userColor || DEFAULT_CURSOR_COLOR,
                    userName || 'Anonymous'
                );
                if (createdId) {
                    injectedStyleIds.add(createdId);
                }
            };

            const handleSelectionChange = (payload: unknown) => {
                if (!isSelectionChangePayload(payload)) return;
                const { userId, userName, userColor, selection } = payload;
                const safeUserId = sanitizeCssIdentifier(userId);
                const currentDecorations = remoteSelections.get(safeUserId) || [];

                const newDecorations = editor.deltaDecorations(currentDecorations, [
                    {
                        range: new monaco.Range(
                            selection.startLineNumber,
                            selection.startColumn,
                            selection.endLineNumber,
                            selection.endColumn
                        ),
                        options: {
                            className: `remote-selection-${safeUserId}`,
                            stickiness: monaco.editor.TrackedRangeStickiness.NeverGrowsWhenTypingAtEdges,
                        },
                    },
                ]);
                remoteSelections.set(safeUserId, newDecorations);

                const createdId = injectUserStyles(
                    safeUserId,
                    userColor || DEFAULT_CURSOR_COLOR,
                    userName || 'Anonymous'
                );
                if (createdId) {
                    injectedStyleIds.add(createdId);
                }
            };

            activeSocket.on('cursor-move', handleCursorMove);
            activeSocket.on('selection-change', handleSelectionChange);

            cleanupSyncRef.current = () => {
                cursorDisposable?.dispose?.();
                selectionDisposable?.dispose?.();
                activeSocket.off?.('cursor-move', handleCursorMove);
                activeSocket.off?.('selection-change', handleSelectionChange);
                for (const styleId of injectedStyleIds) {
                    document.getElementById(styleId)?.remove();
                }
                injectedStyleIds.clear();
            };
        },
        []
    );

    useEffect(() => {
        fontsCancelledRef.current = false;
        return () => {
            fontsCancelledRef.current = true;
        };
    }, []);

    useEffect(() => {
        if (editorRef.current) {
            attachCursorSync(editorRef.current.editor, editorRef.current.monaco, socket, roomId);
        }
        return () => {
            cleanupSyncRef.current?.();
            cleanupSyncRef.current = null;
        };
    }, [attachCursorSync, socket, roomId]);

    const handleEditorDidMount: OnMount = (editor, monaco) => {
        editorRef.current = { editor, monaco };
        if (onMount) onMount(editor, monaco);

        const resolvedMonoFont = getComputedStyle(document.documentElement)
            .getPropertyValue('--font-geist-mono')
            .trim();
        if (resolvedMonoFont) {
            editor.updateOptions({
                fontFamily: `${resolvedMonoFont}, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`,
            });
            document.fonts?.ready
                .then(() => {
                    if (!fontsCancelledRef.current) {
                        monaco.editor.remeasureFonts();
                    }
                })
                .catch(() => {});
        }

        attachCursorSync(editor, monaco, socket, roomId);
    };

    return (
        <div className="w-full h-full border rounded-md overflow-hidden bg-zinc-950">
            <Editor
                height="100%"
                defaultLanguage={language}
                language={language}
                theme={theme}
                value={value}
                onChange={onChange}
                onMount={handleEditorDidMount}
                loading={
                    <div className="flex items-center justify-center h-full text-zinc-400">
                        <Loader2 className="w-6 h-6 animate-spin mr-2" aria-hidden="true" />
                        <span>Loading Editor…</span>
                    </div>
                }
                options={{
                    minimap: { enabled: false },
                    fontSize: 14,
                    lineNumbers: 'on',
                    scrollBeyondLastLine: false,
                    automaticLayout: true,
                    padding: { top: 16, bottom: 16 },
                    fontFamily: 'var(--font-geist-mono), ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
                    cursorBlinking: 'smooth',
                    cursorSmoothCaretAnimation: 'on',
                }}
            />
        </div>
    );
};

export default CodeEditor;
