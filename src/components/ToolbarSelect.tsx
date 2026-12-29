"use client";

import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown, Check, type LucideIcon } from 'lucide-react';
import { cn } from '../lib/utils';

export interface ToolbarSelectOption {
    id: string;
    name: string;
    icon: React.ReactNode;
    color: string;
    bg: string;
}

interface ToolbarSelectProps {
    value: string;
    onChange: (value: string) => void;
    options: readonly ToolbarSelectOption[];
    heading: string;
    headingIcon: LucideIcon;
}

export default function ToolbarSelect({
    value,
    onChange,
    options,
    heading,
    headingIcon: HeadingIcon,
}: ToolbarSelectProps) {
    const [isOpen, setIsOpen] = useState(false);
    const current = options.find((opt) => opt.id === value) || options[0];

    useEffect(() => {
        if (!isOpen) return;

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setIsOpen(false);
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen]);

    return (
        <div className="relative">
            <motion.button
                type="button"
                aria-expanded={isOpen}
                aria-haspopup="listbox"
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.85 }}
                onClick={() => setIsOpen((prev) => !prev)}
                className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/5 transition-colors group"
            >
                <div className={cn("w-6 h-6 rounded-md flex items-center justify-center text-[10px] font-bold border", current.bg, current.color)}>
                    {current.icon}
                </div>
                <span className="text-xs font-medium text-zinc-300 group-hover:text-white transition-colors">
                    {current.name}
                </span>
                <ChevronDown className={cn("w-3.5 h-3.5 text-zinc-500 transition-transform duration-200", isOpen && "rotate-180")} aria-hidden="true" />
            </motion.button>

            <AnimatePresence>
                {isOpen && (
                    <>
                        <div
                            className="fixed inset-0 z-40"
                            onClick={() => setIsOpen(false)}
                        />
                        <motion.div
                            initial={{ opacity: 0, y: 10, scale: 0.95 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: 10, scale: 0.95 }}
                            className="absolute right-0 top-full mt-2 w-48 rounded-xl border border-white/10 bg-[#09090b] shadow-2xl overflow-hidden z-50"
                        >
                            <div className="p-1">
                                <div className="px-2 py-1.5 text-[10px] font-bold text-zinc-500 uppercase tracking-widest flex items-center gap-2">
                                    <HeadingIcon className="w-3 h-3" aria-hidden="true" />
                                    {heading}
                                </div>
                                {options.map((opt) => (
                                    <button
                                        key={opt.id}
                                        type="button"
                                        onClick={() => {
                                            onChange(opt.id);
                                            setIsOpen(false);
                                        }}
                                        className={cn(
                                            "w-full flex items-center gap-3 px-2 py-2 rounded-lg text-xs font-medium transition-all",
                                            value === opt.id
                                                ? "bg-white/10 text-white"
                                                : "text-zinc-400 hover:text-white hover:bg-white/5"
                                        )}
                                    >
                                        <div className={cn("w-6 h-6 rounded-md flex items-center justify-center text-[10px] font-bold border", opt.bg, opt.color)}>
                                            {opt.icon}
                                        </div>
                                        <span className="flex-1 text-left">{opt.name}</span>
                                        {value === opt.id && <Check className="w-3.5 h-3.5 text-white" aria-hidden="true" />}
                                    </button>
                                ))}
                            </div>
                        </motion.div>
                    </>
                )}
            </AnimatePresence>
        </div>
    );
}
