"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  Camera,
  Check,
  LogOut,
  Moon,
  Settings,
  Sun,
  Trash2,
  Upload,
  User,
  X,
} from "lucide-react";
import { useAuth } from "./AuthProvider";
import { useTheme } from "./ThemeProvider";

type DashboardView = "menu" | "profile" | "settings";

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;
const AVATAR_SIZE_PX = 256;

function resizeImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Could not load image file."));
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = AVATAR_SIZE_PX;
        canvas.height = AVATAR_SIZE_PX;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Could not process image."));
          return;
        }

        // Center-crop to a square so avatars never look stretched
        const size = Math.min(img.width, img.height);
        const sx = (img.width - size) / 2;
        const sy = (img.height - size) / 2;
        ctx.drawImage(img, sx, sy, size, size, 0, 0, AVATAR_SIZE_PX, AVATAR_SIZE_PX);
        resolve(canvas.toDataURL("image/jpeg", 0.85));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

export default function UserDashboard() {
  const { user, isAuthenticated, login, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const [view, setView] = useState<DashboardView>("menu");
  const [displayName, setDisplayName] = useState("");
  const [savedNotice, setSavedNotice] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
        setView("menu");
        setSavedNotice(false);
        setAvatarError(null);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  if (!isAuthenticated || !user) {
    return null;
  }

  const initial = (user.name.trim()[0] || user.email[0] || "U").toUpperCase();

  const openDashboard = () => {
    setDisplayName(user.name);
    setView("menu");
    setSavedNotice(false);
    setAvatarError(null);
    setIsOpen(true);
  };

  const closeDashboard = () => {
    setIsOpen(false);
    setView("menu");
    setSavedNotice(false);
    setAvatarError(null);
  };

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setAvatarError(null);

    if (!file.type.startsWith("image/")) {
      setAvatarError("Please choose a valid image file (PNG, JPG, WebP, or GIF).");
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      setAvatarError("Image must be 5 MB or smaller.");
      return;
    }

    setIsUploading(true);
    try {
      const dataUrl = await resizeImageToDataUrl(file);
      login({ ...user, avatarUrl: dataUrl });
    } catch {
      setAvatarError("Could not process that image. Please try another file.");
    } finally {
      setIsUploading(false);
    }
  };

  const handleRemoveAvatar = () => {
    setAvatarError(null);
    const updatedUser = { name: user.name, email: user.email };
    login(updatedUser);
  };

  const handleSaveProfile = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = displayName.trim();
    if (!trimmed) return;
    login({ ...user, name: trimmed });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  };

  const handleLogout = () => {
    closeDashboard();
    logout();
  };

  return (
    <>
      {/* Navbar trigger */}
      <button
        type="button"
        onClick={openDashboard}
        title={user.name}
        aria-label="Open Dashboard"
        aria-expanded={isOpen}
        className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full border border-indigo-400/30 bg-indigo-600 text-sm font-bold text-white shadow-lg shadow-indigo-600/25 hover:bg-indigo-500 hover:scale-105 active:scale-95 transition-all cursor-pointer"
      >
        {user.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={user.avatarUrl}
            alt={user.name}
            className="h-full w-full object-cover"
          />
        ) : (
          initial
        )}
      </button>

      {/* Full-screen Dashboard Card Overlay rendered in document.body to escape navbar backdrop-blur */}
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {isOpen && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                onClick={closeDashboard}
                role="dialog"
                aria-modal="true"
                aria-label="User dashboard"
                className="fixed inset-0 z-[100] flex items-center justify-center bg-[#050505]/85 p-6 backdrop-blur-xl"
              >
                {/* Subtle background glow */}
                <div className="pointer-events-none fixed left-1/2 top-1/2 h-[420px] w-[760px] -translate-x-1/2 -translate-y-1/2 rounded-[100%] bg-indigo-600/15 blur-[120px]" />

                {/* Centered Dash Card */}
                <motion.div
                  initial={{ opacity: 0, scale: 0.96, y: 12 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96, y: 12 }}
                  transition={{ duration: 0.25 }}
                  onClick={(e) => e.stopPropagation()}
                  className="relative z-10 w-full max-w-3xl rounded-2xl border border-white/10 bg-[#0a0a0c]/95 p-8 shadow-2xl shadow-indigo-950/40 backdrop-blur-xl"
                >
                  {/* Header */}
                  <div className="flex items-center justify-between border-b border-white/5 pb-6">
                    <div className="flex items-center gap-4 min-w-0">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-indigo-600 text-base font-bold text-white shadow-lg shadow-indigo-600/30">
                        {user.avatarUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={user.avatarUrl}
                            alt={user.name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          initial
                        )}
                      </div>
                      <div className="min-w-0">
                        <h2 className="truncate text-xl font-black tracking-tight text-white">
                          {user.name}
                        </h2>
                        <p className="truncate text-sm text-zinc-400">
                          {user.email}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={closeDashboard}
                      aria-label="Close dashboard"
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-zinc-400 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Body */}
                  <div className="pt-6">
                    <AnimatePresence mode="wait">
                      {view === "menu" && (
                        <motion.div
                          key="menu"
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -8 }}
                          transition={{ duration: 0.2 }}
                        >
                          <p className="mb-4 text-xs font-semibold uppercase tracking-wider text-zinc-500">
                            Dashboard
                          </p>

                          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                            {/* Profile Card */}
                            <button
                              type="button"
                              onClick={() => {
                                setDisplayName(user.name);
                                setSavedNotice(false);
                                setAvatarError(null);
                                setView("profile");
                              }}
                              className="group flex flex-col items-start rounded-2xl border border-white/10 bg-white/[0.03] p-6 text-left hover:border-indigo-500/40 hover:bg-indigo-600/10 active:scale-[0.98] transition-all cursor-pointer"
                            >
                              <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-indigo-400 group-hover:bg-indigo-600 group-hover:text-white group-hover:border-indigo-500 transition-colors">
                                <User className="h-5 w-5" />
                              </div>
                              <h3 className="text-base font-bold text-white">
                                Profile
                              </h3>
                              <p className="mt-1 text-xs text-zinc-400">
                                Update your profile picture and display name.
                              </p>
                            </button>

                            {/* Settings Card */}
                            <button
                              type="button"
                              onClick={() => setView("settings")}
                              className="group flex flex-col items-start rounded-2xl border border-white/10 bg-white/[0.03] p-6 text-left hover:border-indigo-500/40 hover:bg-indigo-600/10 active:scale-[0.98] transition-all cursor-pointer"
                            >
                              <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-indigo-400 group-hover:bg-indigo-600 group-hover:text-white group-hover:border-indigo-500 transition-colors">
                                <Settings className="h-5 w-5" />
                              </div>
                              <h3 className="text-base font-bold text-white">
                                Settings
                              </h3>
                              <p className="mt-1 text-xs text-zinc-400">
                                Customize appearance and workspace preferences.
                              </p>
                            </button>

                            {/* Log Out Card */}
                            <button
                              type="button"
                              onClick={handleLogout}
                              className="group flex flex-col items-start rounded-2xl border border-red-500/20 bg-red-500/[0.06] p-6 text-left hover:border-red-500/40 hover:bg-red-500/15 active:scale-[0.98] transition-all cursor-pointer"
                            >
                              <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-xl border border-red-500/20 bg-red-500/10 text-red-400 group-hover:bg-red-500 group-hover:text-white group-hover:border-red-500 transition-colors">
                                <LogOut className="h-5 w-5" />
                              </div>
                              <h3 className="text-base font-bold text-red-200 group-hover:text-white transition-colors">
                                Log Out
                              </h3>
                              <p className="mt-1 text-xs text-red-300/70">
                                Sign out of your current LiveCollab session.
                              </p>
                            </button>
                          </div>
                        </motion.div>
                      )}

                      {view === "profile" && (
                        <motion.div
                          key="profile"
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -8 }}
                          transition={{ duration: 0.2 }}
                          className="max-w-md"
                        >
                          <button
                            type="button"
                            onClick={() => setView("menu")}
                            className="mb-5 inline-flex items-center gap-1.5 text-sm font-medium text-zinc-400 hover:text-white transition-colors cursor-pointer"
                          >
                            <ArrowLeft className="h-4 w-4" />
                            Back to dashboard
                          </button>

                          <h3 className="mb-5 text-2xl font-black tracking-tight text-white">
                            Profile
                          </h3>

                          {/* Profile Picture Upload */}
                          <div className="mb-6 flex items-center gap-4">
                            <button
                              type="button"
                              onClick={() => fileInputRef.current?.click()}
                              aria-label="Upload profile picture"
                              className="group relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border border-white/15 bg-indigo-600 text-2xl font-bold text-white shadow-lg shadow-indigo-600/25 cursor-pointer"
                            >
                              {user.avatarUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={user.avatarUrl}
                                  alt={user.name}
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                initial
                              )}
                              <span className="absolute inset-0 flex items-center justify-center bg-black/55 opacity-0 group-hover:opacity-100 transition-opacity">
                                <Camera className="h-5 w-5 text-white" />
                              </span>
                            </button>

                            <div className="space-y-2">
                              <input
                                ref={fileInputRef}
                                type="file"
                                accept="image/*"
                                onChange={handleAvatarChange}
                                className="hidden"
                              />
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  disabled={isUploading}
                                  onClick={() => fileInputRef.current?.click()}
                                  className="inline-flex h-9 items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3.5 text-xs font-semibold text-zinc-100 hover:bg-white/10 disabled:opacity-60 transition-colors cursor-pointer"
                                >
                                  <Upload className="h-3.5 w-3.5" />
                                  {isUploading
                                    ? "Uploading..."
                                    : user.avatarUrl
                                    ? "Change Picture"
                                    : "Upload Picture"}
                                </button>
                                {user.avatarUrl && (
                                  <button
                                    type="button"
                                    onClick={handleRemoveAvatar}
                                    aria-label="Remove profile picture"
                                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-red-500/20 bg-red-500/10 px-3 text-xs font-semibold text-red-300 hover:bg-red-500/20 transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                    Remove
                                  </button>
                                )}
                              </div>
                              <p className="text-[11px] text-zinc-500">
                                PNG, JPG, WebP, or GIF (max 5 MB).
                              </p>
                              {avatarError && (
                                <p role="alert" className="text-xs text-red-400">
                                  {avatarError}
                                </p>
                              )}
                            </div>
                          </div>

                          <form onSubmit={handleSaveProfile} className="space-y-4">
                            <div>
                              <label
                                htmlFor="dashboard-display-name"
                                className="mb-1.5 block text-xs font-medium text-zinc-400"
                              >
                                Display Name
                              </label>
                              <input
                                id="dashboard-display-name"
                                type="text"
                                value={displayName}
                                onChange={(e) => setDisplayName(e.target.value)}
                                className="h-11 w-full rounded-xl border border-white/10 bg-white/5 px-4 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500/50 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                              />
                            </div>

                            <div>
                              <label
                                htmlFor="dashboard-email"
                                className="mb-1.5 block text-xs font-medium text-zinc-400"
                              >
                                Email
                              </label>
                              <input
                                id="dashboard-email"
                                type="email"
                                value={user.email}
                                disabled
                                className="h-11 w-full rounded-xl border border-white/5 bg-white/[0.02] px-4 text-sm text-zinc-500 cursor-not-allowed"
                              />
                            </div>

                            <button
                              type="submit"
                              disabled={!displayName.trim()}
                              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 text-sm font-bold text-white hover:bg-indigo-500 disabled:opacity-50 transition-colors cursor-pointer"
                            >
                              {savedNotice ? (
                                <>
                                  <Check className="h-4 w-4" />
                                  Saved
                                </>
                              ) : (
                                "Save Changes"
                              )}
                            </button>
                          </form>
                        </motion.div>
                      )}

                      {view === "settings" && (
                        <motion.div
                          key="settings"
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -8 }}
                          transition={{ duration: 0.2 }}
                          className="max-w-md"
                        >
                          <button
                            type="button"
                            onClick={() => setView("menu")}
                            className="mb-5 inline-flex items-center gap-1.5 text-sm font-medium text-zinc-400 hover:text-white transition-colors cursor-pointer"
                          >
                            <ArrowLeft className="h-4 w-4" />
                            Back to dashboard
                          </button>

                          <h3 className="mb-4 text-2xl font-black tracking-tight text-white">
                            Settings
                          </h3>

                          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
                            <div className="flex items-center justify-between gap-4">
                              <div>
                                <p className="text-sm font-bold text-white">
                                  Theme
                                </p>
                                <p className="text-xs text-zinc-400">
                                  Currently {theme === "dark" ? "Dark" : "Light"} mode
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={toggleTheme}
                                aria-label="Toggle theme"
                                className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 text-xs font-semibold text-zinc-200 hover:bg-white/10 transition-colors cursor-pointer"
                              >
                                {theme === "dark" ? (
                                  <>
                                    <Sun className="h-4 w-4" />
                                    Light
                                  </>
                                ) : (
                                  <>
                                    <Moon className="h-4 w-4" />
                                    Dark
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
}
