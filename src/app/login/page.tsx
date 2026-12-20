"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { ArrowLeft, ArrowRight, Eye, EyeOff, Lock, Mail, User } from "lucide-react";
import { useAuth } from "../../components/AuthProvider";

type AuthMode = "login" | "signup";

export default function LoginPage() {
  const router = useRouter();
  const { user, isAuthenticated, login, logout } = useAuth();
  const [mode, setMode] = useState<AuthMode>("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isSignUp = mode === "signup";

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setError(null);
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();
    const trimmedName = name.trim();

    if (isSignUp && !trimmedName) {
      setError("Please enter your name.");
      return;
    }

    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setError("Please enter a valid email address.");
      return;
    }

    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    const displayName = trimmedName || trimmedEmail.split("@")[0] || "User";
    login({ name: displayName, email: trimmedEmail });

    const params = new URLSearchParams(window.location.search);
    const nextTarget = params.get("next");
    router.push(nextTarget === "start" ? "/?openStart=1" : "/");
  };

  return (
    <div className="relative flex min-h-screen flex-col bg-[#050505] text-zinc-100 font-sans selection:bg-indigo-500/30 overflow-x-hidden">
      {/* Subtle background glow matching landing page */}
      <div className="pointer-events-none fixed inset-x-0 top-0 mx-auto h-[420px] w-[800px] -translate-y-1/4 rounded-[100%] bg-indigo-600/10 blur-[120px] opacity-40" />

      {/* Top bar */}
      <header className="relative z-10 flex items-center justify-between px-6 py-5 border-b border-white/5 bg-[#050505]/70 backdrop-blur-xl">
        <Link
          href="/"
          className="group flex items-center gap-0 rounded-2xl px-2 py-1"
          aria-label="LiveCollab Home"
        >
          <div className="relative flex h-10 w-10 shrink-0 items-center justify-center">
            <img
              src="/Livecollab.svg"
              alt="LiveCollab logo"
              className="relative z-10 h-7 w-7 object-contain"
            />
          </div>
          <span className="text-xl font-bold tracking-tight text-white -ml-0.5">
            LiveCollab
          </span>
        </Link>

        <Link
          href="/"
          className="inline-flex items-center gap-2 text-sm font-medium text-zinc-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to home
        </Link>
      </header>

      {/* Main auth card */}
      <main className="relative z-10 flex flex-1 items-center justify-center px-6 py-16">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="w-full max-w-md"
        >
          <div className="rounded-2xl border border-white/10 bg-zinc-900/60 p-8 shadow-2xl shadow-indigo-950/30 backdrop-blur-xl">
            {isAuthenticated && user ? (
              <div className="text-center space-y-5">
                <div>
                  <h1 className="text-3xl font-black tracking-tight text-white">
                    You&apos;re signed in
                  </h1>
                  <p className="mt-2 text-sm text-zinc-400">
                    Signed in as <span className="font-semibold text-zinc-200">{user.name}</span> ({user.email})
                  </p>
                </div>
                <div className="flex flex-col gap-3">
                  <Link
                    href="/?openStart=1"
                    className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 text-sm font-bold text-white hover:bg-indigo-500 transition-colors"
                  >
                    Open Start Now
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <button
                    type="button"
                    onClick={logout}
                    className="inline-flex h-11 w-full items-center justify-center rounded-xl border border-white/10 bg-white/5 text-sm font-semibold text-zinc-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
                  >
                    Log Out
                  </button>
                </div>
              </div>
            ) : (
            <>
            <div className="mb-8 text-center">
              <h1 className="text-3xl font-black tracking-tight text-white">
                {isSignUp ? "Create your account" : "Welcome back"}
              </h1>
              <p className="mt-2 text-sm text-zinc-400">
                {isSignUp
                  ? "Sign up to save rooms and collaborate seamlessly."
                  : "Sign in to continue to LiveCollab."}
              </p>
            </div>

            {/* Mode switcher */}
            <div className="mb-6 grid grid-cols-2 rounded-xl border border-white/5 bg-black/40 p-1">
              <button
                type="button"
                onClick={() => switchMode("login")}
                className={`rounded-lg py-2 text-sm font-semibold transition-all cursor-pointer ${
                  !isSignUp
                    ? "bg-white text-black shadow-sm"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => switchMode("signup")}
                className={`rounded-lg py-2 text-sm font-semibold transition-all cursor-pointer ${
                  isSignUp
                    ? "bg-white text-black shadow-sm"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                Sign Up
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              {isSignUp && (
                <div>
                  <label
                    htmlFor="name"
                    className="mb-1.5 block text-xs font-medium text-zinc-400"
                  >
                    Full Name
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                    <input
                      id="name"
                      type="text"
                      autoComplete="name"
                      placeholder="Alex Developer"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="h-11 w-full rounded-xl border border-white/10 bg-white/5 pl-10 pr-4 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500/50 focus:bg-white/10 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 transition-all"
                    />
                  </div>
                </div>
              )}

              <div>
                <label
                  htmlFor="email"
                  className="mb-1.5 block text-xs font-medium text-zinc-400"
                >
                  Email
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                  <input
                    id="email"
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="h-11 w-full rounded-xl border border-white/10 bg-white/5 pl-10 pr-4 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500/50 focus:bg-white/10 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 transition-all"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="password"
                  className="mb-1.5 block text-xs font-medium text-zinc-400"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete={isSignUp ? "new-password" : "current-password"}
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="h-11 w-full rounded-xl border border-white/10 bg-white/5 pl-10 pr-11 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500/50 focus:bg-white/10 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-200 transition-colors cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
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

              <button
                type="submit"
                className="mt-2 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 text-sm font-bold text-white hover:bg-indigo-500 active:scale-[0.98] transition-all cursor-pointer"
              >
                {isSignUp ? "Create Account" : "Sign In"}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>

            <div className="mt-6 border-t border-white/5 pt-5 text-center text-xs text-zinc-500">
              {isSignUp ? "Already have an account? " : "Don't have an account? "}
              <button
                type="button"
                onClick={() => switchMode(isSignUp ? "login" : "signup")}
                className="font-semibold text-indigo-400 hover:text-indigo-300 transition-colors cursor-pointer"
              >
                {isSignUp ? "Sign in" : "Sign up"}
              </button>
            </div>
            </>
            )}
          </div>

          <p className="mt-6 text-center text-xs text-zinc-500">
            Want to jump straight in?{" "}
            <Link
              href="/"
              className="text-zinc-300 underline decoration-white/20 underline-offset-4 hover:text-white transition-colors"
            >
              Continue as guest
            </Link>
          </p>
        </motion.div>
      </main>
    </div>
  );
}
