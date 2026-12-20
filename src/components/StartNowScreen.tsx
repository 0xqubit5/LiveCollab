"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { nanoid } from "nanoid";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, Loader2, LogIn, Plus, X } from "lucide-react";

interface StartNowScreenProps {
  isOpen: boolean;
  onClose: () => void;
}

type ScreenView = "options" | "join";

export default function StartNowScreen({ isOpen, onClose }: StartNowScreenProps) {
  const router = useRouter();
  const [view, setView] = useState<ScreenView>("options");
  const [roomCode, setRoomCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  useEffect(() => {
    if (!isOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  const handleClose = () => {
    setView("options");
    setRoomCode("");
    setError(null);
    setIsCreating(false);
    onClose();
  };

  const handleCreateRoom = () => {
    if (isCreating) return;
    setIsCreating(true);
    const id = nanoid(10);
    router.push(`/room/${id}`);
  };

  const handleJoinRoom = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    let id = roomCode.trim();
    if (!id) {
      setError("Please enter a room code or paste a room link.");
      return;
    }

    if (id.includes("/")) {
      id = id.replace(/\/+$/, "");
      id = id.split("/").pop() || id;
    }

    if (!id) {
      setError("Please enter a valid room code.");
      return;
    }

    router.push(`/room/${id}`);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#050505]/80 p-6 backdrop-blur-xl"
          onClick={handleClose}
          role="dialog"
          aria-modal="true"
          aria-label="Start collaborating"
        >
          {/* Subtle background glow */}
          <div className="pointer-events-none fixed left-1/2 top-1/2 h-[420px] w-[720px] -translate-x-1/2 -translate-y-1/2 rounded-[100%] bg-indigo-600/15 blur-[120px]" />

          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.25 }}
            onClick={(e) => e.stopPropagation()}
            className="relative z-10 w-full max-w-2xl rounded-2xl border border-white/10 bg-zinc-900/80 p-8 shadow-2xl shadow-indigo-950/40 backdrop-blur-xl"
          >
            {/* Close button */}
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close"
              className="absolute right-5 top-5 flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-zinc-400 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>

            <AnimatePresence mode="wait">
              {view === "options" ? (
                <motion.div
                  key="options"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.2 }}
                >
                  <div className="mb-8 pr-10">
                    <h2 className="text-3xl font-black tracking-tight text-white">
                      Start Now
                    </h2>
                    <p className="mt-2 text-sm text-zinc-400">
                      Spin up a fresh collaborative room instantly or join one with a code.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {/* Direct Create Room */}
                    <button
                      type="button"
                      onClick={handleCreateRoom}
                      disabled={isCreating}
                      className="group flex flex-col items-start rounded-2xl border border-indigo-500/30 bg-indigo-600/15 p-6 text-left hover:border-indigo-400/60 hover:bg-indigo-600/25 active:scale-[0.98] disabled:opacity-70 transition-all cursor-pointer"
                    >
                      <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-lg shadow-indigo-600/30">
                        {isCreating ? (
                          <Loader2 className="h-5 w-5 animate-spin" />
                        ) : (
                          <Plus className="h-5 w-5" />
                        )}
                      </div>
                      <h3 className="text-lg font-bold text-white">
                        Create a New Room
                      </h3>
                      <p className="mt-1.5 text-sm text-zinc-400">
                        Jump straight into a new workspace with a shareable link.
                      </p>
                      <span className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-300 group-hover:text-indigo-200 transition-colors">
                        {isCreating ? "Creating room..." : "Create directly"}
                        {!isCreating && <ArrowRight className="h-3.5 w-3.5" />}
                      </span>
                    </button>

                    {/* Join Existing Room */}
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setView("join");
                      }}
                      className="group flex flex-col items-start rounded-2xl border border-white/10 bg-white/[0.03] p-6 text-left hover:border-white/25 hover:bg-white/[0.07] active:scale-[0.98] transition-all cursor-pointer"
                    >
                      <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-white">
                        <LogIn className="h-5 w-5" />
                      </div>
                      <h3 className="text-lg font-bold text-white">
                        Join a Room
                      </h3>
                      <p className="mt-1.5 text-sm text-zinc-400">
                        Have an invite? Enter a room code or paste the link.
                      </p>
                      <span className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-300 group-hover:text-white transition-colors">
                        Enter room code
                        <ArrowRight className="h-3.5 w-3.5" />
                      </span>
                    </button>
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key="join"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.2 }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setView("options");
                    }}
                    className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-zinc-400 hover:text-white transition-colors cursor-pointer"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    Back
                  </button>

                  <div className="mb-6 pr-10">
                    <h2 className="text-3xl font-black tracking-tight text-white">
                      Join a Room
                    </h2>
                    <p className="mt-2 text-sm text-zinc-400">
                      Enter the room code shared with you or paste the full room URL.
                    </p>
                  </div>

                  <form onSubmit={handleJoinRoom} className="space-y-4" noValidate>
                    <div>
                      <label
                        htmlFor="room-code-input"
                        className="mb-2 block text-xs font-medium text-zinc-400"
                      >
                        Room Code
                      </label>
                      <div className="flex flex-col gap-3 sm:flex-row">
                        <input
                          id="room-code-input"
                          type="text"
                          autoFocus
                          placeholder="Enter Room Code..."
                          value={roomCode}
                          onChange={(e) => {
                            setRoomCode(e.target.value);
                            if (error) setError(null);
                          }}
                          className="h-12 flex-1 rounded-xl border border-white/10 bg-white/5 px-4 text-sm font-medium text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500/50 focus:bg-white/10 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 transition-all"
                        />
                        <button
                          type="submit"
                          className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-6 text-sm font-bold text-white hover:bg-indigo-500 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
                        >
                          Join Room
                          <ArrowRight className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {error && (
                      <p
                        role="alert"
                        className="rounded-xl border border-red-500/20 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300"
                      >
                        {error}
                      </p>
                    )}
                  </form>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
