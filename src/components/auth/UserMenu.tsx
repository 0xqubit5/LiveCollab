"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { ChevronDown, LogOut, Shield } from "lucide-react";
import { signOut, useSession } from "@/lib/auth-client";

export default function UserMenu() {
  const pathname = usePathname();
  const router = useRouter();
  const { data: session, isPending, error } = useSession();
  const [open, setOpen] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  if (isPending && !error) {
    return (
      <div
        className="h-9 w-[82px] animate-pulse rounded-lg bg-white/10 light:bg-[#5c3d2e]/15"
        aria-hidden="true"
      />
    );
  }

  if (!session?.user) {
    const authHref =
      pathname && pathname !== "/" && pathname !== "/auth"
        ? `/auth?callbackURL=${encodeURIComponent(pathname)}`
        : "/auth";

    return (
      <Link
        href={authHref}
        prefetch={false}
        className="inline-flex h-9 min-w-[82px] items-center justify-center whitespace-nowrap rounded-lg bg-white px-4 text-sm font-bold text-black transition-[background-color,transform] duration-150 ease-out hover:bg-zinc-200 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[#050505] light:bg-[#6f4528] light:text-[#fbf6ec] light:hover:bg-[#56331c] light:focus-visible:ring-[#6f4528]/60 light:focus-visible:ring-offset-[#f6efe2] motion-reduce:transition-none motion-reduce:active:scale-100"
      >
        Sign In
      </Link>
    );
  }

  const user = session.user;
  const isAdmin = user.role === "admin";
  const initial = (user.name || user.email || "U")[0].toUpperCase();
  const shortName = user.name?.split(" ")[0] || user.email;

  const handleSignOut = async () => {
    setIsSigningOut(true);
    try {
      const result = await signOut();
      if (result?.error) {
        console.error("Sign out failed:", result.error);
        return;
      }
      setOpen(false);
      router.push("/");
      router.refresh();
    } catch (err) {
      console.error("Sign out failed:", err);
    } finally {
      setIsSigningOut(false);
    }
  };

  return (
    <div ref={menuRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 py-1.5 pl-1.5 pr-3 text-sm font-medium text-zinc-100 transition-colors hover:border-white/20 hover:bg-white/10 light:border-[#5c3d2e]/20 light:bg-[#5c3d2e]/7 light:text-[#2b1d14] light:hover:border-[#5c3d2e]/35 light:hover:bg-[#5c3d2e]/14 cursor-pointer"
      >
        {user.image ? (
          <Image
            src={user.image}
            alt={user.name || "User avatar"}
            width={28}
            height={28}
            unoptimized
            referrerPolicy="no-referrer"
            className="h-7 w-7 rounded-full object-cover"
          />
        ) : (
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-indigo-600/30 text-xs font-bold text-indigo-300 light:bg-[#6f4528]/15 light:text-[#5c3920]">
            {initial}
          </span>
        )}
        <span className="hidden max-w-30 truncate sm:inline">
          {shortName}
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 text-zinc-400 light:text-[#5c4332] transition-transform ${
            open ? "rotate-180" : ""
          }`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 mt-2 w-60 overflow-hidden rounded-xl border border-white/10 bg-zinc-900/95 light:border-[#5c3d2e]/20 light:bg-[#fbf6ec]/95 p-1.5 shadow-2xl shadow-black/60 light:shadow-[#4a2e1b]/15 backdrop-blur-xl"
        >
          <div className="border-b border-white/10 light:border-[#5c3d2e]/15 px-3 py-2.5">
            <div className="truncate text-sm font-semibold text-white light:text-[#2b1d14]">
              {user.name || "User"}
            </div>
            <div className="truncate text-xs text-zinc-400 light:text-[#5c4332]">{user.email}</div>
          </div>

          <div className="mt-1 space-y-0.5">
            {isAdmin && (
              <Link
                href="/admin"
                role="menuitem"
                onClick={() => setOpen(false)}
                className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-zinc-200 light:text-[#3a2417] transition-colors hover:bg-white/8 hover:text-white light:hover:bg-[#5c3d2e]/10 light:hover:text-[#2b1d14]"
              >
                <Shield className="h-3.5 w-3.5 text-indigo-400 light:text-[#6f4528]" aria-hidden="true" />
                Admin Dashboard
              </Link>
            )}
            <button
              type="button"
              role="menuitem"
              onClick={handleSignOut}
              disabled={isSigningOut}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-red-300 light:text-[#9c3a2b] transition-colors hover:bg-red-500/10 light:hover:bg-[#9c3a2b]/10 disabled:opacity-60 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              {isSigningOut ? "Signing out…" : "Sign out"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
