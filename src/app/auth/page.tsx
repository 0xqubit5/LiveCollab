import { headers } from "next/headers";
import { redirect } from "next/navigation";
import AuthCard from "@/components/auth/AuthCard";
import { auth, configuredSocialProviders } from "@/lib/auth";

export const dynamic = "force-dynamic";

function getSafeCallbackUrl(value: string | string[] | undefined): string {
  const candidate = Array.isArray(value) ? value[0] : value;
  if (!candidate || !candidate.startsWith("/") || candidate.startsWith("//")) {
    return "/";
  }
  return candidate;
}

export default async function AuthPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (session) {
    redirect("/");
  }

  const resolvedParams = await searchParams;
  const callbackURL = getSafeCallbackUrl(resolvedParams.callbackURL);

  return (
    <AuthCard
      socialProviders={configuredSocialProviders}
      callbackURL={callbackURL}
    />
  );
}
