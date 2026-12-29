"use client";

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
} from "lucide-react";
import { resetPassword } from "@/lib/auth-client";
import ThemeToggle from "../ThemeToggle";

interface ResetPasswordCardProps {
  token: string | null;
  tokenError: string | null;
}

export default function ResetPasswordCard({
  token,
  tokenError,
}: ResetPasswordCardProps) {
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(
    tokenError === "INVALID_TOKEN"
      ? "This password reset link is invalid or has expired."
      : !token
        ? "Missing password reset token. Please request a new link."
        : null
  );
  const [success, setSuccess] = useState(false);

  const canSubmit = Boolean(token) && tokenError !== "INVALID_TOKEN" && !success;

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!token) return;

    setError(null);
    if (newPassword.length < 6) {
      setError("New password must be at least 6 characters long.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setIsLoading(true);
    try {
      const { error: resetError } = await resetPassword({
        newPassword,
        token,
      });
      if (resetError) {
        setError(resetError.message || "Could not reset your password.");
        return;
      }
      setSuccess(true);
    } catch {
      setError("Network error while resetting your password.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[#050505] px-4 py-12 text-zinc-100 light:bg-[#f6efe2] light:text-[#2b1d14] selection:bg-indigo-500/30 light:selection:bg-[#6f4528]/20">
      <div className="pointer-events-none fixed inset-0">
        <div className="absolute left-1/2 top-1/4 h-115 w-190 -translate-x-1/2 -translate-y-1/2 rounded-full bg-indigo-600/15 light:bg-[#a6723e]/16 blur-[130px]" />
      </div>

      <Link
        href="/auth"
        className="absolute left-6 top-6 z-10 inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/3 px-3 py-1.5 text-xs font-medium text-zinc-400 backdrop-blur-md transition-colors hover:border-white/20 hover:bg-white/8 hover:text-white light:border-[#5c3d2e]/20 light:bg-[#fbf6ec]/80 light:text-[#5c4332] light:hover:border-[#5c3d2e]/35 light:hover:bg-[#fbf6ec] light:hover:text-[#2b1d14]"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        Back to sign in
      </Link>
      <ThemeToggle className="absolute right-6 top-6 z-10 backdrop-blur-md" />

      <div
        className="relative z-10 w-full max-w-md rounded-2xl border border-white/10 bg-zinc-900/75 p-8 shadow-2xl shadow-indigo-950/30 light:border-[#5c3d2e]/20 light:bg-[#fbf6ec]/90 light:shadow-[#4a2e1b]/15 backdrop-blur-xl"
      >
        <Link
          href="/"
          className="mb-6 flex items-center justify-center gap-2"
          aria-label="LiveCollab Home"
        >
          <Image
            src="/Livecollab.svg"
            alt="LiveCollab logo"
            width={32}
            height={32}
            preload
            unoptimized
            className="h-8 w-8 object-contain"
          />
          <span className="text-xl font-bold tracking-tight text-white light:text-[#2b1d14]">
            LiveCollab
          </span>
        </Link>

        <div className="mb-6 text-center">
          <h1 className="text-2xl font-bold tracking-tight text-balance text-white light:text-[#2b1d14]">
            Set a new password
          </h1>
          <p className="mt-1.5 text-sm text-zinc-400 light:text-[#5c4332]">
            Choose a strong password for your LiveCollab account.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 flex items-start gap-2.5 rounded-xl border border-red-500/25 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200 light:border-[#9c3a2b]/30 light:bg-[#9c3a2b]/10 light:text-[#8c3224]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400 light:text-[#8c3224]" aria-hidden="true" />
            <span className="leading-relaxed">{error}</span>
          </div>
        )}

        {success ? (
          <div className="space-y-5">
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-3 text-xs text-emerald-200 light:border-[#4e6b3f]/30 light:bg-[#4e6b3f]/10 light:text-[#3d5630]"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400 light:text-[#3d5630]" aria-hidden="true" />
              <span className="leading-relaxed">
                Your password has been updated. You can now sign in with your
                new password.
              </span>
            </div>
            <Link
              href="/auth"
              className="flex h-11 w-full items-center justify-center rounded-xl bg-indigo-600 text-sm font-bold text-white transition-all hover:bg-indigo-500 light:bg-[#6f4528] light:text-[#fbf6ec] light:hover:bg-[#56331c]"
            >
              Continue to Sign In
            </Link>
          </div>
        ) : canSubmit ? (
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <label
                htmlFor="new-password"
                className="mb-1.5 block text-xs font-medium text-zinc-300 light:text-[#3a2417]"
              >
                New password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500 light:text-[#7d614c]" aria-hidden="true" />
                <input
                  id="new-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="Min. 6 characters"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  disabled={isLoading}
                  required
                  minLength={6}
                  className="h-11 w-full rounded-xl border border-white/10 bg-black/40 pl-10 pr-11 text-sm text-zinc-100 placeholder:text-zinc-600 transition-all focus:border-indigo-500/60 focus:bg-black/60 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 light:border-[#5c3d2e]/20 light:bg-[#f6efe2] light:text-[#2b1d14] light:placeholder:text-[#8f7560] light:focus:border-[#6f4528]/50 light:focus:bg-white/80 light:focus:ring-[#6f4528]/30 disabled:opacity-60"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-zinc-500 transition-colors hover:text-zinc-200 light:text-[#7d614c] light:hover:text-[#2b1d14] cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="confirm-new-password"
                className="mb-1.5 block text-xs font-medium text-zinc-300 light:text-[#3a2417]"
              >
                Confirm new password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500 light:text-[#7d614c]" aria-hidden="true" />
                <input
                  id="confirm-new-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="Re-enter your new password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  disabled={isLoading}
                  required
                  minLength={6}
                  className="h-11 w-full rounded-xl border border-white/10 bg-black/40 pl-10 pr-4 text-sm text-zinc-100 placeholder:text-zinc-600 transition-all focus:border-indigo-500/60 focus:bg-black/60 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 light:border-[#5c3d2e]/20 light:bg-[#f6efe2] light:text-[#2b1d14] light:placeholder:text-[#8f7560] light:focus:border-[#6f4528]/50 light:focus:bg-white/80 light:focus:ring-[#6f4528]/30 disabled:opacity-60"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 text-sm font-bold text-white shadow-lg shadow-indigo-900/30 transition-all hover:bg-indigo-500 light:bg-[#6f4528] light:text-[#fbf6ec] light:shadow-[#6f4528]/25 light:hover:bg-[#56331c] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-70 cursor-pointer"
            >
              {isLoading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {isLoading ? "Updating password…" : "Update Password"}
            </button>
          </form>
        ) : (
          <Link
            href="/auth"
            className="flex h-11 w-full items-center justify-center rounded-xl border border-white/10 bg-white/5 text-sm font-semibold text-white transition-all hover:bg-white/10 light:border-[#5c3d2e]/20 light:bg-[#5c3d2e]/7 light:text-[#2b1d14] light:hover:bg-[#5c3d2e]/14"
          >
            Request a new reset link
          </Link>
        )}
      </div>
    </div>
  );
}
