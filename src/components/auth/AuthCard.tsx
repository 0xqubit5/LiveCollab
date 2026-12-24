"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  User,
} from "lucide-react";
import {
  requestPasswordReset,
  signIn,
  signUp,
} from "@/lib/auth-client";
import ThemeToggle from "../ThemeToggle";

export interface AuthCardProps {
  socialProviders: {
    google: boolean;
    github: boolean;
  };
  callbackURL: string;
}

type AuthMode = "sign-in" | "sign-up" | "forgot-password";

function GoogleIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

function GitHubIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
      />
    </svg>
  );
}

export default function AuthCard({
  socialProviders,
  callbackURL,
}: AuthCardProps) {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>("sign-in");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState<"google" | "github" | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const anyBusy = isLoading || oauthLoading !== null;

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setError(null);
    setSuccess(null);
    setPassword("");
    setConfirmPassword("");
    setShowPassword(false);
  };

  const handleOAuth = async (provider: "google" | "github") => {
    setError(null);
    setSuccess(null);

    if (!socialProviders[provider]) {
      const envPrefix = provider === "google" ? "GOOGLE" : "GITHUB";
      setError(
        `${provider === "google" ? "Google" : "GitHub"} OAuth is not configured yet. Add ${envPrefix}_CLIENT_ID and ${envPrefix}_CLIENT_SECRET to .env.local and restart the server.`
      );
      return;
    }

    setOauthLoading(provider);
    try {
      const { error: oauthError } = await signIn.social({
        provider,
        callbackURL,
      });
      if (oauthError) {
        setError(oauthError.message || "Could not start social sign-in.");
        setOauthLoading(null);
      }
    } catch {
      setError("Unable to reach the authentication server. Please try again.");
      setOauthLoading(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError("Please enter your email address.");
      return;
    }

    if (mode === "forgot-password") {
      setIsLoading(true);
      try {
        const { error: resetError } = await requestPasswordReset({
          email: trimmedEmail,
          redirectTo: "/auth/reset-password",
        });
        if (resetError) {
          setError(
            resetError.message || "Unable to request a password reset link."
          );
          return;
        }
        setSuccess(
          "If an account exists for that email, a reset link has been sent. In development, check the server terminal for the mocked link."
        );
      } catch {
        setError("Network error while requesting password reset.");
      } finally {
        setIsLoading(false);
      }
      return;
    }

    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }

    if (mode === "sign-up") {
      const trimmedName = name.trim();
      if (!trimmedName) {
        setError("Please enter your full name.");
        return;
      }
      if (password !== confirmPassword) {
        setError("Passwords do not match.");
        return;
      }

      setIsLoading(true);
      try {
        const { error: signUpError } = await signUp.email({
          name: trimmedName,
          email: trimmedEmail,
          password,
          callbackURL,
        });
        if (signUpError) {
          setError(signUpError.message || "Could not create your account.");
          return;
        }
        router.push(callbackURL);
        router.refresh();
      } catch {
        setError("Network error while creating your account.");
      } finally {
        setIsLoading(false);
      }
      return;
    }

    setIsLoading(true);
    try {
      const { error: signInError } = await signIn.email({
        email: trimmedEmail,
        password,
        callbackURL,
      });
      if (signInError) {
        setError(signInError.message || "Invalid email or password.");
        return;
      }
      router.push(callbackURL);
      router.refresh();
    } catch {
      setError("Network error while signing in.");
    } finally {
      setIsLoading(false);
    }
  };

  const title =
    mode === "sign-in"
      ? "Welcome back"
      : mode === "sign-up"
        ? "Create your account"
        : "Reset your password";

  const subtitle =
    mode === "sign-in"
      ? "Sign in to continue collaborating in LiveCollab."
      : mode === "sign-up"
        ? "Join LiveCollab to manage workspaces and collaborate faster."
        : "Enter your email and we will generate a password reset link.";

  const unconfiguredProviders = [
    !socialProviders.google && "Google",
    !socialProviders.github && "GitHub",
  ].filter(Boolean) as string[];

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[#050505] px-4 py-12 text-zinc-100 light:bg-[#f6efe2] light:text-[#2b1d14] selection:bg-indigo-500/30 light:selection:bg-[#6f4528]/20">
      {/* Subtle atmospheric background */}
      <div className="pointer-events-none fixed inset-0">
        <div className="absolute left-1/2 top-1/4 h-[460px] w-[760px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-indigo-600/15 light:bg-[#a6723e]/16 blur-[130px]" />
        <div className="absolute bottom-0 right-1/4 h-[320px] w-[520px] rounded-full bg-purple-600/10 light:bg-[#8c5a35]/12 blur-[120px]" />
        <div
          className="absolute inset-0 opacity-[0.03]"
          style={{
            backgroundImage:
              "linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)",
            backgroundSize: "48px 48px",
          }}
        />
      </div>

      {/* Back to Home & Theme Toggle */}
      <Link
        href="/"
        className="absolute left-6 top-6 z-10 inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs font-medium text-zinc-400 backdrop-blur-md transition-colors hover:border-white/20 hover:bg-white/[0.08] hover:text-white light:border-[#5c3d2e]/20 light:bg-[#fbf6ec]/80 light:text-[#5c4332] light:hover:border-[#5c3d2e]/35 light:hover:bg-[#fbf6ec] light:hover:text-[#2b1d14]"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        Back to home
      </Link>
      <ThemeToggle className="absolute right-6 top-6 z-10 backdrop-blur-md" />

      {/* Centered Card */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="relative z-10 w-full max-w-md rounded-2xl border border-white/10 bg-zinc-900/75 p-8 shadow-2xl shadow-indigo-950/30 light:border-[#5c3d2e]/20 light:bg-[#fbf6ec]/90 light:shadow-[#4a2e1b]/15 backdrop-blur-xl"
      >
        {/* Brand */}
        <Link
          href="/"
          className="mb-6 flex items-center justify-center gap-2"
          aria-label="LiveCollab Home"
        >
          <img
            src="/Livecollab.svg"
            alt="LiveCollab logo"
            width={32}
            height={32}
            className="h-8 w-8 object-contain"
          />
          <span className="text-xl font-bold tracking-tight text-white light:text-[#2b1d14]">
            LiveCollab
          </span>
        </Link>

        {/* Heading */}
        <div className="mb-6 text-center">
          <h1 className="text-2xl font-bold tracking-tight text-balance text-white light:text-[#2b1d14]">
            {title}
          </h1>
          <p className="mt-1.5 text-sm text-zinc-400 light:text-[#5c4332]">{subtitle}</p>
        </div>

        {/* Mode Switcher */}
        {mode !== "forgot-password" ? (
          <div
            className="mb-6 grid grid-cols-2 rounded-xl border border-white/10 bg-black/40 light:border-[#5c3d2e]/15 light:bg-[#ede2cd] p-1"
            role="tablist"
            aria-label="Authentication mode"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === "sign-in"}
              onClick={() => switchMode("sign-in")}
              className={`rounded-lg py-2 text-xs font-semibold transition-all cursor-pointer ${
                mode === "sign-in"
                  ? "bg-indigo-600 text-white shadow-sm shadow-indigo-900/40 light:bg-[#6f4528] light:text-[#fbf6ec] light:shadow-[#6f4528]/25"
                  : "text-zinc-400 hover:text-white light:text-[#5c4332] light:hover:text-[#2b1d14]"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "sign-up"}
              onClick={() => switchMode("sign-up")}
              className={`rounded-lg py-2 text-xs font-semibold transition-all cursor-pointer ${
                mode === "sign-up"
                  ? "bg-indigo-600 text-white shadow-sm shadow-indigo-900/40 light:bg-[#6f4528] light:text-[#fbf6ec] light:shadow-[#6f4528]/25"
                  : "text-zinc-400 hover:text-white light:text-[#5c4332] light:hover:text-[#2b1d14]"
              }`}
            >
              Create Account
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => switchMode("sign-in")}
            className="mb-5 inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 transition-colors hover:text-white light:text-[#5c4332] light:hover:text-[#2b1d14] cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to sign in
          </button>
        )}

        {/* OAuth Section (Google & GitHub) */}
        {mode !== "forgot-password" && (
          <>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => handleOAuth("google")}
                disabled={anyBusy}
                title={
                  socialProviders.google
                    ? "Continue with Google"
                    : "Configure GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env.local"
                }
                className={`group flex h-11 items-center justify-center gap-2.5 rounded-xl border px-4 text-sm font-medium transition-all ${
                  socialProviders.google
                    ? "border-white/15 bg-white/[0.04] text-zinc-100 hover:border-white/25 hover:bg-white/[0.09] light:border-[#5c3d2e]/20 light:bg-[#f6efe2] light:text-[#2b1d14] light:hover:border-[#5c3d2e]/35 light:hover:bg-[#ede2cd] active:scale-[0.98] cursor-pointer"
                    : "border-dashed border-white/15 bg-white/[0.02] text-zinc-400 hover:border-white/25 hover:text-zinc-200 light:border-[#5c3d2e]/25 light:bg-[#f6efe2]/60 light:text-[#5c4332] light:hover:border-[#5c3d2e]/40 light:hover:text-[#2b1d14] cursor-pointer"
                } disabled:cursor-not-allowed disabled:opacity-60`}
              >
                {oauthLoading === "google" ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <GoogleIcon className="h-4 w-4 shrink-0" />
                )}
                <span>Google</span>
              </button>

              <button
                type="button"
                onClick={() => handleOAuth("github")}
                disabled={anyBusy}
                title={
                  socialProviders.github
                    ? "Continue with GitHub"
                    : "Configure GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET in .env.local"
                }
                className={`group flex h-11 items-center justify-center gap-2.5 rounded-xl border px-4 text-sm font-medium transition-all ${
                  socialProviders.github
                    ? "border-white/15 bg-white/[0.04] text-zinc-100 hover:border-white/25 hover:bg-white/[0.09] light:border-[#5c3d2e]/20 light:bg-[#f6efe2] light:text-[#2b1d14] light:hover:border-[#5c3d2e]/35 light:hover:bg-[#ede2cd] active:scale-[0.98] cursor-pointer"
                    : "border-dashed border-white/15 bg-white/[0.02] text-zinc-400 hover:border-white/25 hover:text-zinc-200 light:border-[#5c3d2e]/25 light:bg-[#f6efe2]/60 light:text-[#5c4332] light:hover:border-[#5c3d2e]/40 light:hover:text-[#2b1d14] cursor-pointer"
                } disabled:cursor-not-allowed disabled:opacity-60`}
              >
                {oauthLoading === "github" ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <GitHubIcon className="h-4 w-4 shrink-0" />
                )}
                <span>GitHub</span>
              </button>
            </div>

            {unconfiguredProviders.length > 0 && (
              <p className="mt-2.5 text-center text-[11px] text-zinc-500 light:text-[#7d614c]">
                {unconfiguredProviders.join(" & ")} OAuth awaiting keys in{" "}
                <code className="rounded-sm bg-white/5 px-1 py-0.5 font-mono text-zinc-400 light:bg-[#5c3d2e]/10 light:text-[#5c4332]">
                  .env.local
                </code>
              </p>
            )}

            <div className="my-6 flex items-center gap-3">
              <div className="h-px flex-1 bg-white/10 light:bg-[#5c3d2e]/15" />
              <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 light:text-[#7d614c]">
                or continue with email
              </span>
              <div className="h-px flex-1 bg-white/10 light:bg-[#5c3d2e]/15" />
            </div>
          </>
        )}

        {/* Feedback Banners */}
        <AnimatePresence mode="wait">
          {error && (
            <motion.div
              key="auth-error"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              role="alert"
              className="mb-4 flex items-start gap-2.5 rounded-xl border border-red-500/25 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
              <span className="leading-relaxed">{error}</span>
            </motion.div>
          )}
          {success && (
            <motion.div
              key="auth-success"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              role="status"
              className="mb-4 flex items-start gap-2.5 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
              <span className="leading-relaxed">{success}</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {mode === "sign-up" && (
            <div>
              <label
                htmlFor="auth-name"
                className="mb-1.5 block text-xs font-medium text-zinc-300 light:text-[#3a2417]"
              >
                Full name
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500 light:text-[#7d614c]" aria-hidden="true" />
                <input
                  id="auth-name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  placeholder="Alex Developer"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  disabled={anyBusy}
                  required
                  className="h-11 w-full rounded-xl border border-white/10 bg-black/40 pl-10 pr-4 text-sm text-zinc-100 placeholder:text-zinc-600 transition-all focus:border-indigo-500/60 focus:bg-black/60 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 light:border-[#5c3d2e]/20 light:bg-[#f6efe2] light:text-[#2b1d14] light:placeholder:text-[#8f7560] light:focus:border-[#6f4528]/50 light:focus:bg-white/80 light:focus:ring-[#6f4528]/30 disabled:opacity-60"
                />
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor="auth-email"
              className="mb-1.5 block text-xs font-medium text-zinc-300 light:text-[#3a2417]"
            >
              Email address
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500 light:text-[#7d614c]" aria-hidden="true" />
              <input
                id="auth-email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={anyBusy}
                required
                className="h-11 w-full rounded-xl border border-white/10 bg-black/40 pl-10 pr-4 text-sm text-zinc-100 placeholder:text-zinc-600 transition-all focus:border-indigo-500/60 focus:bg-black/60 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 light:border-[#5c3d2e]/20 light:bg-[#f6efe2] light:text-[#2b1d14] light:placeholder:text-[#8f7560] light:focus:border-[#6f4528]/50 light:focus:bg-white/80 light:focus:ring-[#6f4528]/30 disabled:opacity-60"
              />
            </div>
          </div>

          {mode !== "forgot-password" && (
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor="auth-password"
                  className="block text-xs font-medium text-zinc-300 light:text-[#3a2417]"
                >
                  Password
                </label>
                {mode === "sign-in" && (
                  <button
                    type="button"
                    onClick={() => switchMode("forgot-password")}
                    className="text-xs font-medium text-indigo-400 transition-colors hover:text-indigo-300 light:text-[#6f4528] light:hover:text-[#4a2e1b] cursor-pointer"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500 light:text-[#7d614c]" aria-hidden="true" />
                <input
                  id="auth-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete={
                    mode === "sign-in" ? "current-password" : "new-password"
                  }
                  placeholder={
                    mode === "sign-in" ? "Enter your password" : "Min. 8 characters"
                  }
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={anyBusy}
                  required
                  minLength={8}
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
          )}

          {mode === "sign-up" && (
            <div>
              <label
                htmlFor="auth-confirm-password"
                className="mb-1.5 block text-xs font-medium text-zinc-300 light:text-[#3a2417]"
              >
                Confirm password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500 light:text-[#7d614c]" aria-hidden="true" />
                <input
                  id="auth-confirm-password"
                  name="confirmPassword"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="Re-enter your password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  disabled={anyBusy}
                  required
                  minLength={8}
                  className="h-11 w-full rounded-xl border border-white/10 bg-black/40 pl-10 pr-4 text-sm text-zinc-100 placeholder:text-zinc-600 transition-all focus:border-indigo-500/60 focus:bg-black/60 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 light:border-[#5c3d2e]/20 light:bg-[#f6efe2] light:text-[#2b1d14] light:placeholder:text-[#8f7560] light:focus:border-[#6f4528]/50 light:focus:bg-white/80 light:focus:ring-[#6f4528]/30 disabled:opacity-60"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={anyBusy}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 text-sm font-bold text-white shadow-lg shadow-indigo-900/30 transition-all hover:bg-indigo-500 light:bg-[#6f4528] light:text-[#fbf6ec] light:shadow-[#6f4528]/25 light:hover:bg-[#56331c] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-70 cursor-pointer"
          >
            {isLoading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {mode === "sign-in"
              ? isLoading
                ? "Signing in…"
                : "Sign In"
              : mode === "sign-up"
                ? isLoading
                  ? "Creating account…"
                  : "Create Account"
                : isLoading
                  ? "Sending reset link…"
                  : "Send Reset Link"}
          </button>
        </form>

        {/* Footer text */}
        {mode !== "forgot-password" && (
          <p className="mt-6 text-center text-xs text-zinc-500 light:text-[#7d614c]">
            {mode === "sign-in" ? (
              <>
                New to LiveCollab?{" "}
                <button
                  type="button"
                  onClick={() => switchMode("sign-up")}
                  className="font-semibold text-indigo-400 transition-colors hover:text-indigo-300 light:text-[#6f4528] light:hover:text-[#4a2e1b] cursor-pointer"
                >
                  Create an account
                </button>
              </>
            ) : (
              <>
                Already have an account?{" "}
                <button
                  type="button"
                  onClick={() => switchMode("sign-in")}
                  className="font-semibold text-indigo-400 transition-colors hover:text-indigo-300 light:text-[#6f4528] light:hover:text-[#4a2e1b] cursor-pointer"
                >
                  Sign in
                </button>
              </>
            )}
          </p>
        )}
      </motion.div>
    </div>
  );
}
