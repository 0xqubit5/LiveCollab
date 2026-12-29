"use client";

import React from 'react';
import { Sparkles } from 'lucide-react';
import ToolbarSelect, { type ToolbarSelectOption } from './ToolbarSelect';

interface LanguageSelectorProps {
    language: string;
    setLanguage: (lang: string) => void;
}

const LANGUAGES: readonly ToolbarSelectOption[] = [
    { id: 'javascript', name: 'JavaScript', icon: 'JS', color: 'text-yellow-400', bg: 'bg-yellow-400/10 border-yellow-400/20' },
    { id: 'python', name: 'Python', icon: 'PY', color: 'text-blue-400', bg: 'bg-blue-400/10 border-blue-400/20' },
    { id: 'java', name: 'Java', icon: 'J', color: 'text-red-400', bg: 'bg-red-400/10 border-red-400/20' },
    { id: 'cpp', name: 'C++', icon: 'C++', color: 'text-green-400', bg: 'bg-purple-400/10 border-purple-400/20' },
];

export default function LanguageSelector({ language, setLanguage }: LanguageSelectorProps) {
    return (
        <ToolbarSelect
            value={language}
            onChange={setLanguage}
            options={LANGUAGES}
            heading="Select Language"
            headingIcon={Sparkles}
        />
    );
}
