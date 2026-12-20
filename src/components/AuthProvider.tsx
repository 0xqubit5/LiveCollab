"use client";

import React, { createContext, useCallback, useContext, useSyncExternalStore } from "react";

export interface AuthUser {
  name: string;
  email: string;
  avatarUrl?: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  isAuthenticated: boolean;
  login: (user: AuthUser) => void;
  logout: () => void;
}

const STORAGE_KEY = "livecollab-user";
const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const listeners = new Set<() => void>();
let cachedRaw: string | null = null;
let cachedUser: AuthUser | null = null;

function subscribe(listener: () => void) {
  listeners.add(listener);
  const handleStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) {
      listener();
    }
  };
  window.addEventListener("storage", handleStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", handleStorage);
  };
}

function getSnapshot(): AuthUser | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === cachedRaw) {
      return cachedUser;
    }
    cachedRaw = raw;
    if (!raw) {
      cachedUser = null;
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<AuthUser>;
    if (parsed && typeof parsed.email === "string" && typeof parsed.name === "string") {
      cachedUser = {
        name: parsed.name,
        email: parsed.email,
        ...(typeof parsed.avatarUrl === "string" ? { avatarUrl: parsed.avatarUrl } : {}),
      };
    } else {
      cachedUser = null;
    }
  } catch {
    cachedRaw = null;
    cachedUser = null;
  }
  return cachedUser;
}

function getServerSnapshot(): AuthUser | null {
  return null;
}

function emitChange() {
  listeners.forEach((listener) => listener());
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const user = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const login = useCallback((nextUser: AuthUser) => {
    const serialized = JSON.stringify(nextUser);
    try {
      window.localStorage.setItem(STORAGE_KEY, serialized);
    } catch {
      // Fall back to in-memory update if storage quota is exceeded
    }
    cachedRaw = serialized;
    cachedUser = nextUser;
    emitChange();
  }, []);

  const logout = useCallback(() => {
    window.localStorage.removeItem(STORAGE_KEY);
    cachedRaw = null;
    cachedUser = null;
    emitChange();
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return context;
}
