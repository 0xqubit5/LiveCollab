"use client";

import React from "react";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "./ThemeProvider";
import { cn } from "@/lib/utils";

interface ThemeToggleProps {
  className?: string;
}

export default function ThemeToggle({ className }: ThemeToggleProps) {
  const { theme, toggleTheme } = useTheme();
  const isDay = theme === "light";

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    toggleTheme({
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    });
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label={isDay ? "Switch to night mode" : "Switch to day mode"}
      aria-pressed={isDay}
      title={isDay ? "Switch to Night" : "Switch to Day"}
      className={cn(
        "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border px-2.5 sm:px-3 text-xs font-semibold transition-colors cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/50",
        "border-white/10 bg-white/[0.05] text-zinc-200 hover:border-white/20 hover:bg-white/[0.1] hover:text-white",
        "light:border-[#5c3d2e]/20 light:bg-[#5c3d2e]/[0.07] light:text-[#4a2e1b] light:hover:border-[#5c3d2e]/35 light:hover:bg-[#5c3d2e]/[0.14] light:hover:text-[#2b1d14] light:focus-visible:ring-[#6f4528]/50",
        className
      )}
    >
      {isDay ? (
        <Sun className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      ) : (
        <Moon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      )}
      <span className="hidden sm:inline">{isDay ? "Day" : "Night"}</span>
    </button>
  );
}
