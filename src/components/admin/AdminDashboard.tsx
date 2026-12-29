"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  AlertCircle,
  ArrowLeft,
  Ban,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Loader2,
  LogOut,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  ShieldOff,
  Users,
} from "lucide-react";
import { authClient } from "@/lib/auth-client";
import ThemeToggle from "../ThemeToggle";

interface AdminUser {
  id: string;
  name: string;
  email: string;
  role?: string | null;
  image?: string | null;
  banned?: boolean | null;
  banReason?: string | null;
  createdAt: string | Date;
}

interface AdminDashboardProps {
  currentUser: {
    id: string;
    name: string;
    email: string;
  };
}

const PAGE_SIZE = 10;
const dateFormatter = new Intl.DateTimeFormat(undefined);

export default function AdminDashboard({ currentUser }: AdminDashboardProps) {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [searchInput, setSearchInput] = useState("");
  const [activeSearch, setActiveSearch] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const requestIdRef = useRef(0);

  const requestUsers = useCallback(async (search: string, nextOffset: number) => {
    const requestId = ++requestIdRef.current;
    try {
      const { data, error: listError } = await authClient.admin.listUsers({
        query: {
          limit: PAGE_SIZE,
          offset: nextOffset,
          ...(search
            ? {
                searchField: "email",
                searchValue: search,
                searchOperator: "contains",
              }
            : {}),
          sortBy: "createdAt",
          sortDirection: "desc",
        },
      });

      if (requestId !== requestIdRef.current) return;

      if (listError) {
        return { error: listError.message || "Failed to load users." };
      }

      return {
        users: (data?.users as AdminUser[]) || [],
        total: data?.total || 0,
      };
    } catch {
      if (requestId !== requestIdRef.current) return;
      return { error: "Network error while loading users." };
    }
  }, []);

  const applyUsersResult = useCallback(
    (result: Awaited<ReturnType<typeof requestUsers>>) => {
      if (!result) return;
      if ("error" in result) {
        setError(result.error ?? "Failed to load users.");
      } else {
        setUsers(result.users);
        setTotal(result.total);
      }
      setIsLoading(false);
    },
    []
  );

  const fetchUsers = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    applyUsersResult(await requestUsers(activeSearch, offset));
  }, [activeSearch, offset, applyUsersResult, requestUsers]);

  useEffect(() => {
    let cancelled = false;
    void requestUsers(activeSearch, offset).then((result) => {
      if (!cancelled) {
        applyUsersResult(result);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeSearch, offset, applyUsersResult, requestUsers]);

  const handleSearch = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const nextSearch = searchInput.trim();
    if (nextSearch !== activeSearch || offset !== 0) {
      setIsLoading(true);
      setError(null);
    }
    setOffset(0);
    setActiveSearch(nextSearch);
  };

  const runUserAction = async (
    userId: string,
    action: () => Promise<{ error?: { message?: string } | null }>,
    {
      fallbackError,
      networkError,
      successMessage,
      refetch = false,
    }: {
      fallbackError: string;
      networkError: string;
      successMessage: string;
      refetch?: boolean;
    }
  ) => {
    setBusyUserId(userId);
    setError(null);
    setNotice(null);
    try {
      const { error: actionError } = await action();
      if (actionError) {
        setError(actionError.message || fallbackError);
        return;
      }
      setNotice(successMessage);
      if (refetch) {
        await fetchUsers();
      }
    } catch {
      setError(networkError);
    } finally {
      setBusyUserId(null);
    }
  };

  const handleToggleRole = (user: AdminUser) => {
    const nextRole = user.role === "admin" ? "user" : "admin";
    return runUserAction(
      user.id,
      () => authClient.admin.setRole({ userId: user.id, role: nextRole }),
      {
        fallbackError: "Failed to update user role.",
        networkError: "Network error while updating user role.",
        successMessage: `Updated ${user.email} role to ${nextRole}.`,
        refetch: true,
      }
    );
  };

  const handleToggleBan = (user: AdminUser) =>
    runUserAction(
      user.id,
      () =>
        user.banned
          ? authClient.admin.unbanUser({ userId: user.id })
          : authClient.admin.banUser({
              userId: user.id,
              banReason: "Suspended by administrator",
            }),
      {
        fallbackError: user.banned
          ? "Failed to unban user."
          : "Failed to ban user.",
        networkError: "Network error while updating ban status.",
        successMessage: user.banned
          ? `Unbanned ${user.email}.`
          : `Banned ${user.email} and revoked active sessions.`,
        refetch: true,
      }
    );

  const handleRevokeSessions = (user: AdminUser) =>
    runUserAction(
      user.id,
      () => authClient.admin.revokeUserSessions({ userId: user.id }),
      {
        fallbackError: "Failed to revoke sessions.",
        networkError: "Network error while revoking sessions.",
        successMessage: `Revoked all active sessions for ${user.email}.`,
      }
    );

  const adminCountOnPage = users.filter((u) => u.role === "admin").length;
  const bannedCountOnPage = users.filter((u) => Boolean(u.banned)).length;
  const pageStart = total === 0 || offset >= total ? 0 : offset + 1;
  const pageEnd = pageStart === 0 ? 0 : Math.min(offset + PAGE_SIZE, total);
  const summaryCards = [
    { label: "Total Accounts", value: total, Icon: Users, iconClass: "text-indigo-400 light:text-[#6f4528]" },
    { label: "Admins (This Page)", value: adminCountOnPage, Icon: ShieldCheck, iconClass: "text-emerald-400 light:text-[#4e6b3f]" },
    { label: "Banned (This Page)", value: bannedCountOnPage, Icon: Ban, iconClass: "text-red-400 light:text-[#9c3a2b]" },
  ];

  return (
    <div className="min-h-screen bg-[#050505] text-zinc-100 light:bg-[#f6efe2] light:text-[#2b1d14] selection:bg-indigo-500/30 light:selection:bg-[#6f4528]/20">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#050505]/80 light:border-[#5c3d2e]/15 light:bg-[#f6efe2]/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
          <div className="flex items-center gap-4">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/3 px-3 py-1.5 text-xs font-medium text-zinc-400 transition-colors hover:border-white/20 hover:bg-white/8 hover:text-white light:border-[#5c3d2e]/20 light:bg-[#fbf6ec]/80 light:text-[#5c4332] light:hover:border-[#5c3d2e]/35 light:hover:bg-[#fbf6ec] light:hover:text-[#2b1d14]"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Home
            </Link>
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-indigo-400 light:text-[#6f4528]" aria-hidden="true" />
              <span className="text-sm font-bold text-white light:text-[#2b1d14]">
                Admin Dashboard
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <ThemeToggle />
            <div className="text-right text-xs">
              <div className="font-semibold text-zinc-200 light:text-[#2b1d14]">
                {currentUser.name}
              </div>
              <div className="text-zinc-500 light:text-[#7d614c]">{currentUser.email}</div>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-10">
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-3xl font-black tracking-tight text-balance text-white light:text-[#2b1d14]">
              User Management
            </h1>
            <p className="mt-1 text-sm text-zinc-400 light:text-[#5c4332]">
              Manage roles, sessions, and access for LiveCollab accounts.
            </p>
          </div>
          <button
            type="button"
            onClick={fetchUsers}
            disabled={isLoading}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/4 px-4 text-xs font-semibold text-zinc-200 transition-colors hover:bg-white/9 light:border-[#5c3d2e]/20 light:bg-[#fbf6ec] light:text-[#3a2417] light:hover:bg-[#ede2cd] disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            Refresh
          </button>
        </div>

        {/* Summary Cards */}
        <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
          {summaryCards.map(({ label, value, Icon, iconClass }) => (
            <div
              key={label}
              className="rounded-2xl border border-white/10 bg-zinc-900/60 light:border-[#5c3d2e]/15 light:bg-[#fbf6ec] p-5"
            >
              <div className="flex items-center justify-between text-xs text-zinc-400 light:text-[#5c4332]">
                <span>{label}</span>
                <Icon className={`h-4 w-4 ${iconClass}`} aria-hidden="true" />
              </div>
              <div className="mt-2 text-2xl font-bold tabular-nums text-white light:text-[#2b1d14]">
                {value}
              </div>
            </div>
          ))}
        </div>

        {/* Feedback */}
        {error && (
          <div
            role="alert"
            className="mb-5 flex items-center gap-2.5 rounded-xl border border-red-500/25 bg-red-500/10 px-4 py-3 text-xs text-red-200 light:border-[#9c3a2b]/30 light:bg-[#9c3a2b]/10 light:text-[#8c3224]"
          >
            <AlertCircle className="h-4 w-4 shrink-0 text-red-400 light:text-[#8c3224]" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}
        {notice && (
          <div
            role="status"
            className="mb-5 flex items-center gap-2.5 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200 light:border-[#4e6b3f]/30 light:bg-[#4e6b3f]/10 light:text-[#3d5630]"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400 light:text-[#3d5630]" aria-hidden="true" />
            <span>{notice}</span>
          </div>
        )}

        {/* Search */}
        <form onSubmit={handleSearch} className="mb-5 flex gap-3">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500 light:text-[#7d614c]" aria-hidden="true" />
            <input
              type="text"
              placeholder="Search users by email…"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="h-10 w-full rounded-xl border border-white/10 bg-zinc-900/70 pl-10 pr-4 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500/60 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 light:border-[#5c3d2e]/20 light:bg-[#fbf6ec] light:text-[#2b1d14] light:placeholder:text-[#8f7560] light:focus:border-[#6f4528]/50 light:focus:ring-[#6f4528]/25"
            />
          </div>
          <button
            type="submit"
            className="h-10 rounded-xl bg-indigo-600 px-5 text-xs font-bold text-white transition-colors hover:bg-indigo-500 light:bg-[#6f4528] light:text-[#fbf6ec] light:hover:bg-[#56331c] cursor-pointer"
          >
            Search
          </button>
          {activeSearch && (
            <button
              type="button"
              onClick={() => {
                setIsLoading(true);
                setError(null);
                setSearchInput("");
                setActiveSearch("");
                setOffset(0);
              }}
              className="h-10 rounded-xl border border-white/10 bg-white/4 px-4 text-xs font-semibold text-zinc-300 transition-colors hover:bg-white/9 light:border-[#5c3d2e]/20 light:bg-[#fbf6ec] light:text-[#3a2417] light:hover:bg-[#ede2cd] cursor-pointer"
            >
              Clear
            </button>
          )}
        </form>

        {/* Users Table */}
        <div className="overflow-hidden rounded-2xl border border-white/10 bg-zinc-900/60 light:border-[#5c3d2e]/15 light:bg-[#fbf6ec] backdrop-blur-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-white/10 bg-black/30 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 light:border-[#5c3d2e]/15 light:bg-[#ede2cd] light:text-[#6e523e]">
                <tr>
                  <th className="px-5 py-3.5">User</th>
                  <th className="px-5 py-3.5">Role</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5">Joined</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 light:divide-[#5c3d2e]/12">
                {isLoading ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-5 py-12 text-center text-sm text-zinc-400"
                    >
                      <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin text-indigo-400" aria-hidden="true" />
                      Loading users…
                    </td>
                  </tr>
                ) : users.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-5 py-12 text-center text-sm text-zinc-500"
                    >
                      No users found.
                    </td>
                  </tr>
                ) : (
                  users.map((user) => {
                    const isSelf = user.id === currentUser.id;
                    const isBusy = busyUserId === user.id;
                    const isAdmin = user.role === "admin";
                    const joined = dateFormatter.format(
                      new Date(user.createdAt)
                    );

                    return (
                      <tr
                        key={user.id}
                        className="transition-colors hover:bg-white/2"
                      >
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-3">
                            {user.image ? (
                              <Image
                                src={user.image}
                                alt={user.name}
                                width={32}
                                height={32}
                                unoptimized
                                referrerPolicy="no-referrer"
                                className="h-8 w-8 rounded-full border border-white/10 object-cover"
                              />
                            ) : (
                              <div className="flex h-8 w-8 items-center justify-center rounded-full border border-indigo-500/30 bg-indigo-500/15 text-xs font-bold text-indigo-300 light:border-[#6f4528]/30 light:bg-[#6f4528]/12 light:text-[#5c3920]">
                                {(user.name || user.email)[0]?.toUpperCase()}
                              </div>
                            )}
                            <div>
                              <div className="font-medium text-white light:text-[#2b1d14]">
                                {user.name || "Unnamed"}{" "}
                                {isSelf && (
                                  <span className="ml-1 rounded-sm bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-300 light:bg-[#5c3d2e]/12 light:text-[#4a2e1b]">
                                    You
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-zinc-500 light:text-[#7d614c]">
                                {user.email}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-4">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                              isAdmin
                                ? "border-indigo-500/30 bg-indigo-500/15 text-indigo-300 light:border-[#6f4528]/30 light:bg-[#6f4528]/12 light:text-[#5c3920]"
                                : "border-white/10 bg-white/5 text-zinc-300 light:border-[#5c3d2e]/15 light:bg-[#ede2cd] light:text-[#5c4332]"
                            }`}
                          >
                            {isAdmin ? "Admin" : "User"}
                          </span>
                        </td>
                        <td className="px-5 py-4">
                          {user.banned ? (
                            <span
                              title={user.banReason || "Banned"}
                              className="inline-flex items-center gap-1 rounded-full border border-red-500/30 bg-red-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-red-300 light:border-[#9c3a2b]/30 light:bg-[#9c3a2b]/12 light:text-[#8c3224]"
                            >
                              Banned
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300 light:border-[#4e6b3f]/30 light:bg-[#4e6b3f]/12 light:text-[#3d5630]">
                              Active
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-4 text-xs tabular-nums text-zinc-400 light:text-[#5c4332]">
                          {joined}
                        </td>
                        <td className="px-5 py-4">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => handleToggleRole(user)}
                              disabled={isSelf || isBusy}
                              title={
                                isSelf
                                  ? "Cannot change your own role"
                                  : isAdmin
                                    ? "Demote to user"
                                    : "Promote to admin"
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/4 px-2.5 py-1.5 text-[11px] font-medium text-zinc-200 transition-colors hover:bg-white/9 light:border-[#5c3d2e]/20 light:bg-[#f6efe2] light:text-[#3a2417] light:hover:bg-[#ede2cd] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                            >
                              {isAdmin ? (
                                <ShieldOff className="h-3.5 w-3.5" aria-hidden="true" />
                              ) : (
                                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                              {isAdmin ? "Set User" : "Set Admin"}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRevokeSessions(user)}
                              disabled={isBusy}
                              title="Revoke all sessions"
                              className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/4 px-2.5 py-1.5 text-[11px] font-medium text-zinc-200 transition-colors hover:bg-white/9 light:border-[#5c3d2e]/20 light:bg-[#f6efe2] light:text-[#3a2417] light:hover:bg-[#ede2cd] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                            >
                              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                              Revoke
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleBan(user)}
                              disabled={isSelf || isBusy}
                              title={
                                isSelf
                                  ? "Cannot ban yourself"
                                  : user.banned
                                    ? "Unban user"
                                    : "Ban user"
                              }
                              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer ${
                                user.banned
                                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20 light:border-[#4e6b3f]/30 light:bg-[#4e6b3f]/10 light:text-[#3d5630] light:hover:bg-[#4e6b3f]/20"
                                  : "border-red-500/30 bg-red-500/10 text-red-300 hover:bg-red-500/20 light:border-[#9c3a2b]/30 light:bg-[#9c3a2b]/10 light:text-[#8c3224] light:hover:bg-[#9c3a2b]/20"
                              }`}
                            >
                              <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                              {user.banned ? "Unban" : "Ban"}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="flex items-center justify-between border-t border-white/10 px-5 py-3.5 text-xs text-zinc-400 light:border-[#5c3d2e]/15 light:text-[#5c4332]">
            <span className="tabular-nums">
              Showing {pageStart}–{pageEnd} of {total}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setIsLoading(true);
                  setError(null);
                  setOffset((prev) => Math.max(0, prev - PAGE_SIZE));
                }}
                disabled={offset === 0 || isLoading}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/4 transition-colors hover:bg-white/9 light:border-[#5c3d2e]/20 light:bg-[#f6efe2] light:hover:bg-[#ede2cd] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                aria-label="Previous page"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsLoading(true);
                  setError(null);
                  setOffset((prev) => prev + PAGE_SIZE);
                }}
                disabled={offset + PAGE_SIZE >= total || isLoading}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/4 transition-colors hover:bg-white/9 light:border-[#5c3d2e]/20 light:bg-[#f6efe2] light:hover:bg-[#ede2cd] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                aria-label="Next page"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
