import React, { useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Users, FileCode, Trash2, ChevronRight, ChevronDown, MessageSquare, Files, Folder, FolderOpen, FilePlus, FolderPlus, Download } from 'lucide-react';
import { cn } from '../lib/utils';

interface SidebarFile {
    name: string;
    language: string;
    content: string;
}

interface SidebarUser {
    id?: string;
    name?: string;
    color?: string;
}

interface FileTreeFileNode extends SidebarFile {
    type: 'file';
}

interface FileTreeFolderNode {
    type: 'folder';
    children: Record<string, FileTreeNode>;
}

type FileTreeNode = FileTreeFileNode | FileTreeFolderNode;

interface FileTreeItemProps {
    name: string;
    node: FileTreeNode;
    path: string;
    activeFile: string;
    onFileSelect: (name: string) => void;
    onDeleteFile: (name: string) => void;
    activeFolder: string;
    onFolderSelect: (path: string) => void;
    level?: number;
}

interface SidebarProps {
    activeCount: number;
    files: Record<string, SidebarFile>;
    activeFile: string;
    onFileSelect: (name: string) => void;
    onCreateFile: (name: string) => void;
    onDeleteFile: (name: string) => void;
    activeTab: 'files' | 'chat';
    onTabChange: (tab: 'files' | 'chat') => void;
    users?: SidebarUser[];
    children?: React.ReactNode;
}

const RESERVED_TREE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const createEmptyNodeMap = (): Record<string, FileTreeNode> =>
    Object.create(null) as Record<string, FileTreeNode>;

const sortTreeKeys = (nodes: Record<string, FileTreeNode>) =>
    Object.keys(nodes).sort((a, b) => {
        const isAFolder = nodes[a].type === 'folder';
        const isBFolder = nodes[b].type === 'folder';
        if (isAFolder && !isBFolder) return -1;
        if (!isAFolder && isBFolder) return 1;
        return a.localeCompare(b);
    });

// Helper to get icon based on extension
const getFileIcon = (fileName: string) => {
    const ext = fileName.split('.').pop()?.toLowerCase();
    switch (ext) {
        case 'js':
        case 'jsx':
            return <span className="text-yellow-400 font-bold text-[10px] w-5 shrink-0 text-center">JS</span>;
        case 'ts':
        case 'tsx':
            return <span className="text-blue-400 font-bold text-[10px] w-5 shrink-0 text-center">TS</span>;
        case 'py':
            return <span className="text-blue-300 font-bold text-[10px] w-5 shrink-0 text-center">PY</span>;
        case 'java':
            return <span className="text-red-500 font-bold text-[10px] w-5 shrink-0 text-center">J</span>;
        case 'cpp':
            return <span className="text-green-500 font-bold text-[10px] w-5 shrink-0 text-center">C++</span>;
        case 'c':
            return <span className="text-purple-400 font-bold text-[10px] w-5 shrink-0 text-center">C</span>;
        case 'html':
            return <span className="text-orange-400 font-bold text-[10px] w-5 shrink-0 text-center">&lt;&gt;</span>;
        case 'css':
            return <span className="text-blue-300 font-bold text-[10px] w-5 shrink-0 text-center">#</span>;
        default:
            return (
                <span className="w-5 shrink-0 flex items-center justify-center">
                    <FileCode className="w-3.5 h-3.5 text-zinc-500" aria-hidden="true" />
                </span>
            );
    }
};

// Helper to build tree from flat file paths
const buildFileTree = (files: Record<string, SidebarFile>): Record<string, FileTreeNode> => {
    const tree = createEmptyNodeMap();
    Object.keys(files).forEach((path) => {
        const parts = path.split('/').filter((part) => part.length > 0 && !RESERVED_TREE_KEYS.has(part));
        if (parts.length === 0) return;

        let current = tree;
        for (let index = 0; index < parts.length; index++) {
            const part = parts[index];
            const isLeaf = index === parts.length - 1;
            const existing = current[part];

            if (isLeaf) {
                if (!existing) {
                    current[part] = { ...files[path], type: 'file' };
                }
                break;
            }

            if (!existing) {
                const folder: FileTreeFolderNode = {
                    type: 'folder',
                    children: createEmptyNodeMap(),
                };
                current[part] = folder;
                current = folder.children;
            } else if (existing.type === 'folder') {
                current = existing.children;
            } else {
                break;
            }
        }
    });
    return tree;
};

const FileTreeItem = ({ name, node, path, activeFile, onFileSelect, onDeleteFile, activeFolder, onFolderSelect, level = 0 }: FileTreeItemProps) => {
    const [isOpen, setIsOpen] = useState(true);

    if (node.type === 'file') {
        return (
            <div
                onClick={() => onFileSelect(path)}
                style={{ paddingLeft: `${level * 12 + 8}px` }}
                className={cn(
                    "group flex items-center gap-2 py-1.5 pr-2 rounded-r-md cursor-pointer transition-colors border-l-2",
                    activeFile === path
                        ? "bg-indigo-500/10 border-indigo-500 text-indigo-400"
                        : "border-transparent text-zinc-400 hover:bg-white/5 hover:text-zinc-200"
                )}
            >
                {getFileIcon(name)}
                <span className="text-xs truncate flex-1">{name}</span>
                {path !== 'main.js' && (
                    <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); onDeleteFile(path); }}
                        aria-label={`Delete ${name}`}
                        className="opacity-0 group-hover:opacity-100 p-0.5 hover:bg-red-500/20 hover:text-red-400 rounded-sm transition-all"
                    >
                        <Trash2 className="w-3 h-3" aria-hidden="true" />
                    </button>
                )}
            </div>
        );
    }

    // Folder
    return (
        <div>
            <div
                onClick={(e) => {
                    e.stopPropagation();
                    onFolderSelect(path);
                    setIsOpen(!isOpen);
                }}
                style={{ paddingLeft: `${level * 12 + 8}px` }}
                className={cn(
                    "flex items-center gap-2 py-1.5 pr-2 cursor-pointer transition-colors select-none",
                    activeFolder === path
                        ? "text-white bg-white/10"
                        : "text-zinc-500 hover:text-zinc-300 hover:bg-white/5"
                )}
            >
                {isOpen ? <ChevronDown className="w-3 h-3 flex-none" aria-hidden="true" /> : <ChevronRight className="w-3 h-3 flex-none" aria-hidden="true" />}
                {isOpen ? <FolderOpen className="w-3.5 h-3.5 flex-none text-indigo-500/70" aria-hidden="true" /> : <Folder className="w-3.5 h-3.5 flex-none" aria-hidden="true" />}
                <span className="text-xs font-bold truncate">{name}</span>
            </div>
            <AnimatePresence initial={false}>
                {isOpen && (
                    <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="overflow-hidden"
                    >
                        {sortTreeKeys(node.children).map((childName) => (
                            <FileTreeItem
                                key={childName}
                                name={childName}
                                node={node.children[childName]}
                                path={`${path ? path + '/' : ''}${childName}`}
                                activeFile={activeFile}
                                onFileSelect={onFileSelect}
                                onDeleteFile={onDeleteFile}
                                activeFolder={activeFolder}
                                onFolderSelect={onFolderSelect}
                                level={level + 1}
                            />
                        ))}
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
};

export default function Sidebar({
    activeCount,
    files,
    activeFile,
    onFileSelect,
    onCreateFile,
    onDeleteFile,
    activeTab,
    onTabChange,
    users = [],
    children
}: SidebarProps) {
    const [creatingMode, setCreatingMode] = useState<'file' | 'folder' | null>(null);
    const [newItemName, setNewItemName] = useState("");
    const [activeFolder, setActiveFolder] = useState<string>("");
    const isDownloadingRef = useRef(false);

    const handleCreateSubmit = (e: React.FormEvent, type: 'file' | 'folder') => {
        e.preventDefault();
        if (newItemName.trim()) {
            let finalPath = "";
            if (activeFolder) {
                finalPath = activeFolder + "/" + newItemName.trim();
            } else {
                finalPath = newItemName.trim();
            }

            if (type === 'folder') {
                finalPath += '/.keep';
            }

            onCreateFile(finalPath);
            setNewItemName("");
            setCreatingMode(null);
        }
    };

    const handleDownload = async () => {
        if (isDownloadingRef.current) return;
        isDownloadingRef.current = true;
        try {
            const { default: JSZip } = await import('jszip');
            const zip = new JSZip();

            Object.keys(files).forEach((path) => {
                if (path !== '.keep' && !path.endsWith('/.keep')) { // Skip placeholder files
                    zip.file(path, files[path].content);
                }
            });

            const content = await zip.generateAsync({ type: "blob" });
            const url = URL.createObjectURL(content);
            try {
                const link = document.createElement('a');
                link.href = url;
                link.download = "LiveCollab-project.zip";
                link.click();
            } finally {
                // Defer revocation so browsers finish reading the blob URL after click()
                setTimeout(() => URL.revokeObjectURL(url), 0);
            }
        } catch (error) {
            console.error('Failed to download project zip:', error);
        } finally {
            isDownloadingRef.current = false;
        }
    };

    const fileTree = useMemo(() => buildFileTree(files), [files]);

    return (
        <div className="w-64 bg-[#09090b]/50 border-r border-white/5 flex flex-col h-full">
            {/* Tabs */}
            <div className="flex items-center border-b border-white/5 bg-[#09090b]/50">
                <button
                    onClick={() => onTabChange('files')}
                    className={cn(
                        "flex-1 h-10 flex items-center justify-center gap-2 text-xs font-medium transition-colors border-b-2",
                        activeTab === 'files' ? "border-indigo-500 text-indigo-400 bg-indigo-500/5" : "border-transparent text-zinc-500 hover:text-zinc-300 hover:bg-white/5"
                    )}
                >
                    <Files className="w-3.5 h-3.5" aria-hidden="true" />
                    Explorer
                </button>
                <button
                    onClick={() => onTabChange('chat')}
                    className={cn(
                        "flex-1 h-10 flex items-center justify-center gap-2 text-xs font-medium transition-colors border-b-2",
                        activeTab === 'chat' ? "border-indigo-500 text-indigo-400 bg-indigo-500/5" : "border-transparent text-zinc-500 hover:text-zinc-300 hover:bg-white/5"
                    )}
                >
                    <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                    Chat
                </button>
            </div>

            <div className="flex-1 overflow-hidden relative">
                {activeTab === 'files' ? (
                    <div className="absolute inset-0 overflow-y-auto custom-scrollbar flex flex-col">
                        <div className="flex-1 p-2 space-y-4">
                            <div className="space-y-1">
                                <div
                                    className={cn(
                                        "px-2 pb-2 flex items-center justify-between group cursor-pointer rounded-md",
                                        activeFolder === "" ? "bg-white/5" : ""
                                    )}
                                    onClick={() => setActiveFolder("")}
                                >
                                    <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest">Workspace</span>
                                    <div className="flex items-center gap-1 opacity-100 transition-all">
                                        <button
                                            type="button"
                                            onClick={(e) => { e.stopPropagation(); handleDownload(); }}
                                            className="p-1 rounded-md hover:bg-white/10 text-zinc-500 hover:text-indigo-400"
                                            title="Download Project"
                                            aria-label="Download Project"
                                        >
                                            <Download className="w-3.5 h-3.5" aria-hidden="true" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={(e) => { e.stopPropagation(); setCreatingMode('file'); }}
                                            className="p-1 rounded-md hover:bg-white/10 text-zinc-500 hover:text-white"
                                            title="New File"
                                            aria-label="New File"
                                        >
                                            <FilePlus className="w-3.5 h-3.5" aria-hidden="true" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={(e) => { e.stopPropagation(); setCreatingMode('folder'); }}
                                            className="p-1 rounded-md hover:bg-white/10 text-zinc-500 hover:text-white"
                                            title="New Folder"
                                            aria-label="New Folder"
                                        >
                                            <FolderPlus className="w-3.5 h-3.5" aria-hidden="true" />
                                        </button>
                                    </div>
                                </div>

                                {/* New Input */}
                                <AnimatePresence>
                                    {creatingMode && (
                                        <motion.form
                                            initial={{ opacity: 0, height: 0 }}
                                            animate={{ opacity: 1, height: 'auto' }}
                                            exit={{ opacity: 0, height: 0 }}
                                            onSubmit={(e) => handleCreateSubmit(e, creatingMode)}
                                            className="px-2 mb-2"
                                        >
                                            <div className="flex items-center gap-2 bg-[#1e1e1e] border border-indigo-500/50 rounded-md px-2 py-1">
                                                {creatingMode === 'folder' ? <Folder className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" /> : <FileCode className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />}
                                                <input
                                                    autoFocus
                                                    type="text"
                                                    value={newItemName}
                                                    onChange={(e) => setNewItemName(e.target.value)}
                                                    onBlur={() => {
                                                        if (!newItemName) setCreatingMode(null);
                                                    }}
                                                    placeholder={
                                                        creatingMode === 'file'
                                                            ? (activeFolder ? `${activeFolder}/file.js` : "filename.js")
                                                            : (activeFolder ? `${activeFolder}/folder` : "folder name")
                                                    }
                                                    className="w-full bg-transparent text-xs text-white focus:outline-none"
                                                />
                                            </div>
                                        </motion.form>
                                    )}
                                </AnimatePresence>

                                {/* Recursive File Tree */}
                                <div className="space-y-0.5">
                                    {sortTreeKeys(fileTree).map((name) => (
                                        <FileTreeItem
                                            key={name}
                                            name={name}
                                            node={fileTree[name]}
                                            path={name}
                                            activeFile={activeFile}
                                            onFileSelect={onFileSelect}
                                            onDeleteFile={onDeleteFile}
                                            activeFolder={activeFolder}
                                            onFolderSelect={setActiveFolder}
                                        />
                                    ))}
                                </div>
                            </div>
                        </div>

                        {/* Active Users */}
                        <div className="p-2 border-t border-white/5 bg-[#09090b]/30">
                            <div className="px-2 pb-2 flex items-center gap-2">
                                <Users className="w-3.5 h-3.5 text-zinc-500" aria-hidden="true" />
                                <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest tabular-nums">
                                    Participants ({users.length || activeCount})
                                </span>
                            </div>
                            <div className="px-2 space-y-1">
                                {users.length > 0 ? (
                                    users.map((user, idx) => (
                                        <div key={user.id || idx} className="flex items-center gap-2 px-2 py-1.5 rounded-md bg-white/5 border border-white/5 overflow-hidden">
                                            <div
                                                className="w-2 h-2 rounded-full flex-none"
                                                style={{ backgroundColor: user.color || '#10b981' }}
                                            />
                                            <div className="flex flex-col min-w-0 flex-1">
                                                <span className="text-xs text-zinc-300 font-medium truncate">
                                                    {user.name || 'Anonymous'}
                                                </span>
                                                <span className="text-[10px] text-zinc-600 font-mono tabular-nums truncate">
                                                    ID: {user.id ? user.id.slice(0, 4) : '????'}
                                                </span>
                                            </div>
                                        </div>
                                    ))
                                ) : (
                                    <div className="text-xs text-zinc-600 px-2 italic">Syncing users…</div>
                                )}
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="absolute inset-0">
                        {children}
                    </div>
                )}
            </div>
        </div>
    );
}
