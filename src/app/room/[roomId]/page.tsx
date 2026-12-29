"use client";

import React, { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import Image from 'next/image';
import { useParams } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { useSocket } from '../../../hooks/useSocket';
import { Terminal, Play, Share2, Loader2, Code2, Command, Sidebar as SidebarIcon, PenTool, X } from 'lucide-react';
import { executeCode } from '../../../lib/piston';
import { cn } from '../../../lib/utils';
import Sidebar from '../../../components/Sidebar';
import LanguageSelector from '../../../components/LanguageSelector';
import ThemeSelector from '../../../components/ThemeSelector';
import Chat from '../../../components/Chat';
import { useSession } from '@/lib/auth-client';

const CodeEditor = dynamic(() => import('../../../components/CodeEditor'), {
    ssr: false,
});

const Whiteboard = dynamic(() => import('../../../components/Whiteboard'), {
    ssr: false,
});

interface RoomFile {
    name: string;
    language: string;
    content: string;
}

interface RoomUser {
    id: string;
    name: string;
    color?: string;
}

interface CodeChangePayload {
    fileName: string;
    code: string;
}

const EXT_LANGUAGE: Record<string, string> = {
    js: 'javascript',
    py: 'python',
    java: 'java',
    cpp: 'cpp',
};

export default function RoomPage() {
    const { roomId: rawRoomId } = useParams();
    const roomId = Array.isArray(rawRoomId) ? rawRoomId[0] : rawRoomId;
    const socket = useSocket();
    const { data: session, isPending: isSessionPending } = useSession();
    const sessionUserName = session?.user?.name || "";
    const sessionUserImage = session?.user?.image || null;

    // View Mode
    const [viewMode, setViewMode] = useState<'code' | 'whiteboard'>('code');

    // State for File System
    const [files, setFiles] = useState<Record<string, RoomFile>>({
        "main.js": { name: "main.js", language: "javascript", content: "// Start coding here...\nconsole.log('Hello!!');" }
    });
    const [openFiles, setOpenFiles] = useState<string[]>(["main.js"]);
    const [activeFile, setActiveFile] = useState("main.js");
    const activeFileRef = useRef(activeFile);
    const openFilesRef = useRef(openFiles);
    const copyTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    // Identity & Chat
    const [sidebarTab, setSidebarTab] = useState<'files' | 'chat'>('files');
    const [users, setUsers] = useState<RoomUser[]>([]);
    const currentUser = users.find((u) => u.id === socket?.id);
    const userName = currentUser?.name || sessionUserName || "Guest";

    const [output, setOutput] = useState("");
    const [isRunning, setIsRunning] = useState(false);
    const [theme, setTheme] = useState("vs-dark");
    const [sidebarOpen, setSidebarOpen] = useState(true);
    const [showToast, setShowToast] = useState(false);

    useEffect(() => {
        activeFileRef.current = activeFile;
    }, [activeFile]);

    useEffect(() => {
        openFilesRef.current = openFiles;
    }, [openFiles]);

    useEffect(() => {
        return () => {
            if (copyTimeoutRef.current !== null) {
                clearTimeout(copyTimeoutRef.current);
                copyTimeoutRef.current = null;
            }
        };
    }, []);

    // Initial file sync and socket listeners
    useEffect(() => {
        if (!socket || !roomId || isSessionPending) return;

        // Join room using authenticated Better Auth display name when signed in
        socket.emit('join-room', { roomId, userName: sessionUserName });

        const handleSyncFiles = (serverFiles: Record<string, RoomFile>) => {
            if (serverFiles && Object.keys(serverFiles).length > 0) {
                setFiles(serverFiles);
                if (!Object.hasOwn(serverFiles, activeFileRef.current)) {
                    const firstFile = Object.keys(serverFiles)[0];
                    setActiveFile(firstFile);
                    setOpenFiles((prev) => (prev.includes(firstFile) ? prev : [...prev, firstFile]));
                }
            }
        };

        const handleActiveUsers = (roomUsers: RoomUser[]) => {
            setUsers(roomUsers);
        };

        const handleFileCreated = (newFile: RoomFile) => {
            setFiles((prev) => ({ ...prev, [newFile.name]: newFile }));
        };

        const handleFileDeleted = (fileName: string) => {
            setFiles((prev) => {
                const newFiles = { ...prev };
                delete newFiles[fileName];
                return newFiles;
            });
            setOpenFiles((prev) => prev.filter((f) => f !== fileName));

            if (activeFileRef.current === fileName) {
                const remaining = openFilesRef.current.filter((f) => f !== fileName);
                setActiveFile(remaining.length > 0 ? remaining[remaining.length - 1] : "main.js");
            }
        };

        const handleRemoteCodeChange = ({ fileName, code }: CodeChangePayload) => {
            setFiles((prev) => {
                if (!prev[fileName]) return prev;
                return {
                    ...prev,
                    [fileName]: { ...prev[fileName], content: code }
                };
            });
        };

        socket.on('sync-files', handleSyncFiles);
        socket.on('active-users', handleActiveUsers);
        socket.on('file-created', handleFileCreated);
        socket.on('file-deleted', handleFileDeleted);
        socket.on('code-change', handleRemoteCodeChange);

        return () => {
            socket.off('sync-files', handleSyncFiles);
            socket.off('active-users', handleActiveUsers);
            socket.off('file-created', handleFileCreated);
            socket.off('file-deleted', handleFileDeleted);
            socket.off('code-change', handleRemoteCodeChange);
        };
    }, [socket, roomId, isSessionPending, sessionUserName]);

    const handleCodeChange = (newCode: string | undefined) => {
        if (!activeFile) return;
        const val = newCode || "";
        setFiles((prev) => {
            if (!prev[activeFile]) return prev;
            return {
                ...prev,
                [activeFile]: { ...prev[activeFile], content: val }
            };
        });

        if (socket && roomId) {
            socket.emit('code-change', { roomId, fileName: activeFile, code: val });
        }
    };

    const handleFileSelect = (name: string) => {
        if (!openFiles.includes(name)) {
            setOpenFiles(prev => [...prev, name]);
        }
        setActiveFile(name);
        setViewMode('code'); // Switch to code view when selecting a file
    };

    const handleCreateFile = (name: string) => {
        if (files[name]) return;
        const ext = name.split('.').pop()?.toLowerCase() ?? '';
        const lang = Object.hasOwn(EXT_LANGUAGE, ext) ? EXT_LANGUAGE[ext] : 'javascript';

        const newFile: RoomFile = { name, language: lang, content: "" };
        setFiles((prev) => ({ ...prev, [name]: newFile }));

        if (!openFiles.includes(name)) {
            setOpenFiles(prev => [...prev, name]);
        }
        setActiveFile(name);

        if (roomId) {
            socket?.emit('create-file', { roomId, fileName: name, language: lang });
        }
    };

    const handleDeleteFile = (name: string) => {
        if (name === 'main.js') return;
        if (roomId) {
            socket?.emit('delete-file', { roomId, fileName: name });
        }
    };

    const handleCloseFile = (e: React.MouseEvent, name: string) => {
        e.stopPropagation();
        const newOpenFiles = openFiles.filter(f => f !== name);
        setOpenFiles(newOpenFiles);
        if (activeFile === name) {
            if (newOpenFiles.length > 0) {
                setActiveFile(newOpenFiles[newOpenFiles.length - 1]);
            } else {
                setActiveFile("");
            }
        }
    };

    const currentFileFn = files[activeFile];
    const activeContent = currentFileFn?.content || "";
    const activeLanguage = currentFileFn?.language || "javascript";

    const runCode = async () => {
        if (!activeFile) return;
        setIsRunning(true);
        setOutput(`running ${activeFile}…\n`);
        try {
            const result = await executeCode(activeLanguage, activeContent);
            const run = result?.run;
            if (!run) {
                setOutput("Error executing code. Please try again.");
                return;
            }
            setOutput(run.output || run.stderr || "No output returned.");
        } catch {
            setOutput("Error executing code. Please try again.");
        } finally {
            setIsRunning(false);
        }
    };

    const copyRoomId = async () => {
        try {
            await navigator.clipboard.writeText(window.location.href);
            setShowToast(true);
            if (copyTimeoutRef.current !== null) {
                clearTimeout(copyTimeoutRef.current);
            }
            copyTimeoutRef.current = setTimeout(() => {
                copyTimeoutRef.current = null;
                setShowToast(false);
            }, 2000);
        } catch (err) {
            console.error("Failed to copy room link:", err);
        }
    };

    const handleSetLanguage = (vid: string) => {
        if (!activeFile) return;
        setFiles((prev) => {
            if (!prev[activeFile]) return prev;
            return {
                ...prev,
                [activeFile]: { ...prev[activeFile], language: vid }
            };
        });
    };

    return (
        <div className="flex flex-col h-screen bg-[#030304] text-zinc-100 font-sans overflow-hidden selection:bg-indigo-500/30">
            {/* Atmosphere */}
            <div className="fixed inset-0 pointer-events-none z-0">
                <div className="absolute top-[-20%] left-[20%] w-125 h-125 bg-indigo-500/10 rounded-full blur-[120px]" />
            </div>

            {/* Navbar */}
            <header className="flex-none h-14 px-4 flex items-center justify-between border-b border-white/8 bg-black/40 backdrop-blur-xl sticky top-0 z-50">
                <div className="flex items-center gap-4">
                    <button
                        type="button"
                        onClick={() => setSidebarOpen(!sidebarOpen)}
                        aria-label={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
                        className="p-2 rounded-lg hover:bg-white/5 text-zinc-400 hover:text-white transition-colors"
                    >
                        <SidebarIcon className="w-5 h-5" aria-hidden="true" />
                    </button>
                    <Link href="/" className="flex items-center gap-0">
                        <div className="relative flex h-11 w-11 shrink-0 items-center justify-center">
                            <Image
                            src="/Livecollab.svg"
                            alt="LiveCollab logo"
                            width={24}
                            height={24}
                            preload
                            unoptimized
                            className="relative z-10 h-6 w-6 object-contain"
                            />
                        </div>
                    <span className="font-bold text-sm tracking-tight text-white -ml-2">LiveCollab</span></Link>

                    <div className="h-6 w-px bg-white/10 mx-2 hidden md:block" />

                    {/* View Toggle - Now in Top Navbar */}
                    <div className="flex items-center p-1 rounded-lg bg-white/5 border border-white/5">
                        <button
                            onClick={() => setViewMode('code')}
                            className={cn(
                                "px-3 py-1 text-xs font-medium rounded-md transition-all flex items-center gap-2",
                                viewMode === 'code' ? "bg-indigo-600 text-white shadow" : "text-zinc-400 hover:text-zinc-200"
                            )}
                        >
                            <Code2 className="w-3.5 h-3.5" aria-hidden="true" />
                            Code
                        </button>
                        <button
                            onClick={() => setViewMode('whiteboard')}
                            className={cn(
                                "px-3 py-1 text-xs font-medium rounded-md transition-all flex items-center gap-2",
                                viewMode === 'whiteboard' ? "bg-indigo-600 text-white shadow" : "text-zinc-400 hover:text-zinc-200"
                            )}
                        >
                            <PenTool className="w-3.5 h-3.5" aria-hidden="true" />
                            Board
                        </button>
                    </div>
                </div>

                <div className="flex items-center gap-3">
                    <ThemeSelector theme={theme} setTheme={setTheme} />
                    <LanguageSelector language={activeLanguage} setLanguage={handleSetLanguage} />

                    <div className="h-6 w-px bg-white/10 mx-2"></div>

                    <motion.button onClick={copyRoomId} whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }} className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-medium border border-white/5 transition-all text-zinc-400 hover:text-white">
                        <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                        Share
                    </motion.button>

                    <motion.button onClick={runCode} disabled={isRunning} whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }} className="relative group overflow-hidden px-5 py-1.5 rounded-lg">
                        <div className="absolute inset-0 bg-linear-to-r from-indigo-600 to-purple-600 group-hover:opacity-90 transition-opacity"></div>
                        <div className="relative flex items-center gap-2 text-white text-xs font-bold tracking-wide">
                            {isRunning ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />}
                            Run
                        </div>
                    </motion.button>

                    {sessionUserImage ? (
                        <Image
                            src={sessionUserImage}
                            alt={userName}
                            width={32}
                            height={32}
                            unoptimized
                            referrerPolicy="no-referrer"
                            className="w-8 h-8 rounded-full border border-indigo-500/30 object-cover"
                        />
                    ) : (
                        <div className="w-8 h-8 rounded-full bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center text-xs font-bold text-indigo-400">
                            {userName[0] ? userName[0].toUpperCase() : '?'}
                        </div>
                    )}
                </div>
            </header>

            {/* Main Area */}
            <div className="flex-1 flex overflow-hidden z-10">
                <AnimatePresence initial={false}>
                    {sidebarOpen && (
                        <motion.div initial={{ width: 0, opacity: 0 }} animate={{ width: 250, opacity: 1 }} exit={{ width: 0, opacity: 0 }} className="bg-[#09090b]/50 border-r border-white/5 overflow-hidden backdrop-blur-sm">
                            <Sidebar
                                activeCount={users.length}
                                files={files}
                                activeFile={activeFile}
                                onFileSelect={handleFileSelect}
                                onCreateFile={handleCreateFile}
                                onDeleteFile={handleDeleteFile}
                                activeTab={sidebarTab}
                                onTabChange={setSidebarTab}
                                users={users}
                            >
                                <Chat roomId={roomId ?? ""} socket={socket} userName={userName} />
                            </Sidebar>
                        </motion.div>
                    )}
                </AnimatePresence>

                <main className="flex-1 flex flex-col min-w-0 bg-[#0c0c0e]/50 backdrop-blur-sm relative">
                    <div className="flex-1 flex overflow-hidden">
                        {viewMode === 'code' ? (
                            <>
                                {/* Editor Area */}
                                <div className="flex-1 flex flex-col min-w-0 border-r border-white/5">
                                    {/* Tabs Container */}
                                    <div className="flex-none h-9 flex items-center bg-[#09090b] border-b border-white/5 px-2 gap-1 overflow-x-auto custom-scrollbar">
                                        {openFiles.map((fileName) => (
                                            <div
                                                key={fileName}
                                                onClick={() => setActiveFile(fileName)}
                                                className={cn(
                                                    "flex items-center gap-2 px-3 py-1.5 rounded-t-lg border-t border-l border-r text-xs font-medium min-w-30 cursor-pointer transition-colors max-w-50 group relative select-none",
                                                    activeFile === fileName
                                                        ? "bg-[#1e1e1e] border-white/10 text-white"
                                                        : "bg-transparent border-transparent text-zinc-500 hover:bg-white/5"
                                                )}
                                            >
                                                <span className={cn(activeFile === fileName ? "text-yellow-400" : "text-zinc-600")}>
                                                    {fileName.endsWith('js') ? 'JS' : fileName.endsWith('py') ? 'PY' : '#'}
                                                </span>
                                                <span className="truncate flex-1">{fileName}</span>
                                                <button
                                                    type="button"
                                                    onClick={(e) => handleCloseFile(e, fileName)}
                                                    aria-label={`Close ${fileName}`}
                                                    className="opacity-0 group-hover:opacity-100 hover:bg-white/10 rounded-sm p-0.5 transition-all text-zinc-400 hover:text-white"
                                                >
                                                    <X className="w-3 h-3" aria-hidden="true" />
                                                </button>
                                            </div>
                                        ))}
                                    </div>

                                    <div className="flex-1 relative">
                                        {activeFile ? (
                                            <CodeEditor
                                                value={activeContent}
                                                onChange={handleCodeChange}
                                                language={activeLanguage}
                                                theme={theme}
                                                socket={socket}
                                                roomId={roomId ?? ""}
                                            />
                                        ) : (
                                            <div className="flex items-center justify-center h-full text-zinc-500 text-sm">
                                                No file is open
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {/* Terminal Area */}
                                <div className="w-1/3 min-w-75 flex flex-col border-l border-white/5 bg-[#09090b]">
                                    <div className="flex-none h-9 flex items-center px-4 border-b border-white/5 bg-[#09090b] justify-between">
                                        <div className="flex items-center gap-2 text-zinc-400">
                                            <Terminal className="w-3.5 h-3.5" aria-hidden="true" />
                                            <span className="text-[10px] font-bold tracking-widest uppercase">Terminal</span>
                                        </div>
                                        {output && (
                                            <button
                                                onClick={() => setOutput("")}
                                                className="text-[10px] text-zinc-600 hover:text-zinc-400 uppercase tracking-widest"
                                            >
                                                Clear
                                            </button>
                                        )}
                                    </div>
                                    <div className="flex-1 p-4 font-mono text-xs overflow-auto custom-scrollbar bg-[#0c0c0e]">
                                        {output ? (
                                            <div className="text-zinc-300 whitespace-pre-wrap font-mono leading-relaxed">
                                                <div className="flex items-center gap-2 text-zinc-500 mb-3 border-b border-white/5 pb-2">
                                                    <span className="text-green-500">➜</span>
                                                    <span>node {activeFile}</span>
                                                </div>
                                                {output}
                                            </div>
                                        ) : (
                                            <div className="h-full flex flex-col items-center justify-center text-zinc-700 space-y-3">
                                                <div className="w-12 h-12 rounded-xl bg-white/5 flex items-center justify-center">
                                                    <Command className="w-6 h-6 opacity-50" aria-hidden="true" />
                                                </div>
                                                <p className="text-sm">Ready to compile…</p>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </>
                        ) : (
                            // Whiteboard Mode
                            <div className="flex-1 relative bg-[#1e1e1e]">
                                <Whiteboard roomId={roomId ?? ""} socket={socket} />
                            </div>
                        )}
                    </div>
                </main>
            </div>

            {/* Footer */}
            <div className="flex-none h-6 bg-[#007acc] flex items-center justify-between px-3 text-[10px] text-white">
                <div className="flex items-center gap-3">
                    <div className="flex items-center gap-1">
                        <Share2 className="w-3 h-3" aria-hidden="true" />
                        <span>{activeFile || 'No file'}</span>
                    </div>
                    <span className="tabular-nums">{users.length} users active</span>
                </div>
                <div className="flex items-center gap-2">
                    <span>UTF-8</span>
                    <span>{activeLanguage.toUpperCase()}</span>
                </div>
            </div>

            {/* Toast */}
            <AnimatePresence>
                {showToast && (
                    <motion.div initial={{ opacity: 0, y: 50 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 20 }} className="fixed bottom-10 left-1/2 -translate-x-1/2 px-4 py-2 bg-white text-black font-semibold rounded-full shadow-2xl z-50 flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-green-500"></span>
                        Link Copied!
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}
