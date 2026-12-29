"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  User,
  type LucideIcon,
} from "lucide-react";
import {
  requestPasswordReset,
  signIn,
  signUp,
} from "@/lib/auth-client";
export interface AuthCardProps {
  socialProviders: {
    google: boolean;
    github: boolean;
  };
  callbackURL: string;
  initialError?: string | null;
}

type AuthMode = "sign-in" | "sign-up" | "forgot-password";
const COMMON_PASSWORDS = new Set([
  "12345678",
  "password",
  "password123",
  "qwerty",
  "welcome",
  "iloveyou",
]);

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

const AUTH_TABS = [
  { mode: "sign-in", label: "Sign In" },
  { mode: "sign-up", label: "Create Account" },
] as const;

const OAUTH_PROVIDERS = [
  { id: "google", label: "Google", envPrefix: "GOOGLE", Icon: GoogleIcon },
  { id: "github", label: "GitHub", envPrefix: "GITHUB", Icon: GitHubIcon },
] as const;

const MODE_COPY: Record<
  AuthMode,
  { title: string; subtitle: string; submit: string; loading: string }
> = {
  "sign-in": {
    title: "Welcome back",
    subtitle: "Sign in to continue collaborating in LiveCollab.",
    submit: "Sign In",
    loading: "Signing in…",
  },
  "sign-up": {
    title: "Create your account",
    subtitle: "Join LiveCollab to manage workspaces and collaborate faster.",
    submit: "Create Account",
    loading: "Creating account…",
  },
  "forgot-password": {
    title: "Reset your password",
    subtitle: "Enter your email and we will generate a password reset link.",
    submit: "Send Reset Link",
    loading: "Sending reset link…",
  },
};

const INPUT_CLASS =
  "h-11 w-full rounded-xl border border-white/10 bg-black/40 pl-10 text-sm text-zinc-100 placeholder:text-zinc-600 transition-all focus:border-indigo-500/60 focus:bg-black/60 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 disabled:opacity-60";

interface AuthFieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
  id: string;
  label: string;
  icon: LucideIcon;
  labelAction?: React.ReactNode;
  endAdornment?: React.ReactNode;
}

function AuthField({
  id,
  label,
  icon: Icon,
  labelAction,
  endAdornment,
  ...inputProps
}: AuthFieldProps) {
  return (
    <div>
      <div className={labelAction ? "mb-1.5 flex items-center justify-between" : "mb-1.5"}>
        <label htmlFor={id} className="block text-xs font-medium text-zinc-300">
          {label}
        </label>
        {labelAction}
      </div>
      <div className="relative">
        <Icon
          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
          aria-hidden="true"
        />
        <input
          id={id}
          required
          className={`${INPUT_CLASS} ${endAdornment ? "pr-11" : "pr-4"}`}
          {...inputProps}
        />
        {endAdornment}
      </div>
    </div>
  );
}

export default function AuthCard({
  socialProviders,
  callbackURL,
  initialError = null,
}: AuthCardProps) {
  const router = useRouter();
  const prefersReducedMotion = useReducedMotion();
  const [mode, setMode] = useState<AuthMode>("sign-in");
  const [isEmailOpen, setIsEmailOpen] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState<"google" | "github" | null>(
    null
  );
  const [error, setError] = useState<string | null>(initialError);
  const [success, setSuccess] = useState<string | null>(null);

  const anyBusy = isLoading || oauthLoading !== null;
  const showEmailForm = mode !== "sign-in" || isEmailOpen;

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
      const config = OAUTH_PROVIDERS.find((p) => p.id === provider);
      if (config) {
        setError(
          `${config.label} OAuth is not configured yet. Add ${config.envPrefix}_CLIENT_ID and ${config.envPrefix}_CLIENT_SECRET to .env.local and restart the server.`
        );
      }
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
    if (password.length < 6) {
      setError("Password must be at least 6 characters long.");
      return;
    }
    const isSignUp = mode === "sign-up";
    const trimmedName = name.trim();

    if (isSignUp) {
      if (!trimmedName) return setError("Please enter your full name.");
      if (password !== confirmPassword) return setError("Passwords do not match.");
      if (COMMON_PASSWORDS.has(password.toLowerCase())) {
        return setError("This password is too common. Please choose a stronger one.");
      }
    }

    const credentials = { email: trimmedEmail, password, callbackURL };
    const fallbackError = isSignUp
      ? "Could not create your account."
      : "Invalid email or password.";
    const networkError = isSignUp
      ? "Network error while creating your account."
      : "Network error while signing in.";

    setIsLoading(true);
    try {
      const { error: authError } = isSignUp
        ? await signUp.email({ ...credentials, name: trimmedName })
        : await signIn.email(credentials);

      if (authError) {
        setIsLoading(false);
        return setError(authError.message || fallbackError);
      }

      router.push(callbackURL);
      router.refresh();
    } catch {
      setIsLoading(false);
      setError(networkError);
    }
  };

  const isSignIn = mode === "sign-in";
  const isSignUp = mode === "sign-up";
  const isForgot = mode === "forgot-password";
  const copy = MODE_COPY[mode];
  const unconfiguredProviders = OAUTH_PROVIDERS.filter(
    (p) => !socialProviders[p.id]
  ).map((p) => p.label);

  const feedback = error
    ? {
        key: "auth-error",
        role: "alert" as const,
        text: error,
        Icon: AlertCircle,
        box: "border-red-500/25 bg-red-500/10 text-red-200",
        icon: "text-red-400",
      }
    : success
      ? {
          key: "auth-success",
          role: "status" as const,
          text: success,
          Icon: CheckCircle2,
          box: "border-emerald-500/25 bg-emerald-500/10 text-emerald-200",
          icon: "text-emerald-400",
        }
      : null;

  const collapsed = prefersReducedMotion
    ? { opacity: 0 }
    : { height: 0, opacity: 0, y: -8 };
  const expanded = prefersReducedMotion
    ? { opacity: 1 }
    : { height: "auto", opacity: 1, y: 0 };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[#050505] px-4 py-12 text-zinc-100 selection:bg-indigo-500/30">
      {/* Background glow */}
      <div className="pointer-events-none fixed inset-0">
        <div className="absolute left-1/2 top-1/4 h-[460px] w-[760px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-indigo-600/15 blur-[130px]" />
        <div className="absolute bottom-0 right-1/4 h-[320px] w-[520px] rounded-full bg-purple-600/10 blur-[120px]" />
      </div>

      <Link
        href="/"
        className="absolute left-6 top-6 z-10 inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs font-medium text-zinc-400 backdrop-blur-md transition-colors hover:border-white/20 hover:bg-white/[0.08] hover:text-white"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        Back to home
      </Link>

      <motion.div
        initial={prefersReducedMotion ? false : { opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.35 }}
        className="relative z-10 w-full max-w-md rounded-2xl border border-white/10 bg-zinc-900/75 p-8 shadow-2xl shadow-indigo-950/30 backdrop-blur-xl"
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
          <span className="text-xl font-bold tracking-tight text-white">
            LiveCollab
          </span>
        </Link>

        {/* Heading */}
        <div className="mb-6 text-center">
          <h1 className="text-2xl font-bold tracking-tight text-balance text-white">
            {copy.title}
          </h1>
          <p className="mt-1.5 text-sm text-zinc-400">{copy.subtitle}</p>
        </div>

        {/* Mode Switcher / Back link */}
        {isForgot ? (
          <button
            type="button"
            onClick={() => switchMode("sign-in")}
            disabled={anyBusy}
            className="mb-5 inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 transition-colors hover:text-white disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to sign in
          </button>
        ) : (
          <div
            className="mb-6 grid grid-cols-2 rounded-xl border border-white/10 bg-black/40 p-1"
            role="tablist"
            aria-label="Authentication mode"
          >
            {AUTH_TABS.map((tab) => {
              const active = mode === tab.mode;
              return (
                <button
                  key={tab.mode}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => switchMode(tab.mode)}
                  disabled={anyBusy}
                  className={`rounded-lg py-2 text-xs font-semibold transition-all disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer ${
                    active
                      ? "bg-indigo-600 text-white shadow-sm shadow-indigo-900/40"
                      : "text-zinc-400 hover:text-white"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        )}

        {/* OAuth Section */}
        {isSignIn && (
          <>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {OAUTH_PROVIDERS.map(({ id, label, envPrefix, Icon }) => {
                const enabled = socialProviders[id];
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleOAuth(id)}
                    disabled={anyBusy}
                    title={
                      enabled
                        ? `Continue with ${label}`
                        : `Configure ${envPrefix}_CLIENT_ID and ${envPrefix}_CLIENT_SECRET in .env.local`
                    }
                    className={`group flex h-11 items-center justify-center gap-2.5 rounded-xl border px-4 text-sm font-medium transition-all disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer ${
                      enabled
                        ? "border-white/15 bg-white/[0.04] text-zinc-100 hover:border-white/25 hover:bg-white/[0.09] active:scale-[0.98]"
                        : "border-dashed border-white/15 bg-white/[0.02] text-zinc-400 hover:border-white/25 hover:text-zinc-200"
                    }`}
                  >
                    {oauthLoading === id ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Icon className="h-4 w-4 shrink-0" />
                    )}
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            {unconfiguredProviders.length > 0 && (
              <p className="mt-2.5 text-center text-[11px] text-zinc-500">
                {unconfiguredProviders.join(" & ")} OAuth awaiting keys in{" "}
                <code className="rounded-sm bg-white/5 px-1 py-0.5 font-mono text-zinc-400">
                  .env.local
                </code>
              </p>
            )}

            <div className="my-6 flex items-center gap-3">
              <div className="h-px flex-1 bg-white/10" />
              <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                or
              </span>
              <div className="h-px flex-1 bg-white/10" />
            </div>
          </>
        )}

        {/* Feedback Banner */}
        <AnimatePresence mode="wait">
          {feedback && (
            <motion.div
              key={feedback.key}
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              role={feedback.role}
              className={`mb-4 flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs ${feedback.box}`}
            >
              <feedback.Icon
                className={`mt-0.5 h-4 w-4 shrink-0 ${feedback.icon}`}
                aria-hidden="true"
              />
              <span className="leading-relaxed">{feedback.text}</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Email Toggle */}
        {isSignIn && (
          <button
            type="button"
            onClick={() => setIsEmailOpen((prev) => !prev)}
            disabled={anyBusy}
            aria-expanded={isEmailOpen}
            aria-controls="auth-email-form"
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-4 text-sm font-medium text-zinc-100 transition-colors hover:border-white/25 hover:bg-white/[0.09] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/60 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
          >
            <Mail className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Sign in with Email</span>
            <ChevronDown
              className={`ml-0.5 h-4 w-4 shrink-0 text-zinc-400 transition-transform duration-200 motion-reduce:transition-none ${
                isEmailOpen ? "rotate-180" : ""
              }`}
              aria-hidden="true"
            />
          </button>
        )}

        {/* Collapsible Email Form */}
        <AnimatePresence initial={false}>
          {showEmailForm && (
            <motion.div
              key="auth-email-panel"
              id="auth-email-form"
              initial={collapsed}
              animate={expanded}
              exit={collapsed}
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { duration: 0.28, ease: [0.22, 1, 0.36, 1] }
              }
              className="-mx-1 overflow-hidden px-1"
            >
              <form
                onSubmit={handleSubmit}
                className={`space-y-4 pb-1 ${isSignIn ? "pt-4" : "pt-0.5"}`}
                noValidate
              >
                {isSignUp && (
                  <AuthField
                    id="auth-name"
                    name="name"
                    label="Full name"
                    icon={User}
                    type="text"
                    autoComplete="name"
                    placeholder="Alex Developer"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    disabled={anyBusy}
                  />
                )}

                <AuthField
                  id="auth-email"
                  name="email"
                  label="Email address"
                  icon={Mail}
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={anyBusy}
                />

                {!isForgot && (
                  <AuthField
                    id="auth-password"
                    name="password"
                    label="Password"
                    icon={Lock}
                    type={showPassword ? "text" : "password"}
                    autoComplete={isSignIn ? "current-password" : "new-password"}
                    placeholder={isSignIn ? "Enter your password" : "Min. 8 characters"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={anyBusy}
                    minLength={8}
                    labelAction={
                      isSignIn && (
                        <button
                          type="button"
                          onClick={() => switchMode("forgot-password")}
                          disabled={anyBusy}
                          className="text-xs font-medium text-indigo-400 transition-colors hover:text-indigo-300 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
                        >
                          Forgot password?
                        </button>
                      )
                    }
                    endAdornment={
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-zinc-500 transition-colors hover:text-zinc-200 cursor-pointer"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    }
                  />
                )}

                {isSignUp && (
                  <AuthField
                    id="auth-confirm-password"
                    name="confirmPassword"
                    label="Confirm password"
                    icon={Lock}
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    placeholder="Re-enter your password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    disabled={anyBusy}
                    minLength={8}
                  />
                )}

                <button
                  type="submit"
                  disabled={anyBusy}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 text-sm font-bold text-white shadow-lg shadow-indigo-900/30 transition-all hover:bg-indigo-500 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-70 cursor-pointer"
                >
                  {isLoading && (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  )}
                  {isLoading ? copy.loading : copy.submit}
                </button>
              </form>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Footer */}
        {!isForgot && (
          <p className="mt-6 text-center text-xs text-zinc-500">
            {isSignIn ? "New to LiveCollab? " : "Already have an account? "}
            <button
              type="button"
              onClick={() => switchMode(isSignIn ? "sign-up" : "sign-in")}
              disabled={anyBusy}
              className="font-semibold text-indigo-400 transition-colors hover:text-indigo-300 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
            >
              {isSignIn ? "Create an account" : "Sign in"}
            </button>
          </p>
        )}
      </motion.div>
    </div>
  );
}
