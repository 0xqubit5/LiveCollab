import { headers } from "next/headers";
import { redirect } from "next/navigation";
import AuthCard from "@/components/auth/AuthCard";
import { ensureAuthSchema, getAuth, getConfiguredSocialProviders } from "@/lib/auth";

export const dynamic = "force-dynamic";

function hasControlChar(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code < 0x20 || code === 0x7f) {
      return true;
    }
  }
  return false;
}

function getSafeCallbackUrl(value: string | string[] | undefined): string {
  const candidate = Array.isArray(value) ? value[0] : value;
  if (
    !candidate ||
    !candidate.startsWith("/") ||
    candidate.startsWith("//") ||
    candidate.includes("\\") ||
    hasControlChar(candidate)
  ) {
    return "/";
  }
  try {
    const resolved = new URL(candidate, "http://localhost");
    if (resolved.origin !== "http://localhost") {
      return "/";
    }
  } catch {
    return "/";
  }
  return candidate;
}

export default async function AuthPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const requestHeaders = await headers();
  let session = null;
  let initialError: string | null = null;

  try {
    await ensureAuthSchema();
    session = await getAuth().api.getSession({
      headers: requestHeaders,
    });
  } catch (err) {
    console.error("[AuthPage] Failed to load session:", err);
    initialError =
      "Authentication service is temporarily unavailable. Check your database connection and try again.";
  }

  if (session) {
    redirect("/");
  }

  const resolvedParams = await searchParams;
  const callbackURL = getSafeCallbackUrl(resolvedParams.callbackURL);

  return (
    <AuthCard
      socialProviders={getConfiguredSocialProviders()}
      callbackURL={callbackURL}
      initialError={initialError}
    />
  );
}
