"use client";

import React from 'react';
import { Palette, Moon, Sun, MonitorSmartphone } from 'lucide-react';
import ToolbarSelect, { type ToolbarSelectOption } from './ToolbarSelect';

interface ThemeSelectorProps {
    theme: string;
    setTheme: (theme: string) => void;
}

const THEMES: readonly ToolbarSelectOption[] = [
    { id: 'vs-dark', name: 'Dark', icon: <Moon className="w-3.5 h-3.5" aria-hidden="true" />, color: 'text-green-400', bg: 'bg-black border-indigo-400/20' },
    { id: 'vs-light', name: 'VS Light', icon: <Sun className="w-3.5 h-3.5" aria-hidden="true" />, color: 'text-black', bg: 'bg-white border-red-400/20' },
    { id: 'hc-black', name: 'High Contrast', icon: <MonitorSmartphone className="w-3.5 h-3.5" aria-hidden="true" />, color: 'text-yellow-400', bg: 'bg-zinc-400/10 border-zinc-400/20' },
];

export default function ThemeSelector({ theme, setTheme }: ThemeSelectorProps) {
    return (
        <ToolbarSelect
            value={theme}
            onChange={setTheme}
            options={THEMES}
            heading="Select Theme"
            headingIcon={Palette}
        />
    );
}
