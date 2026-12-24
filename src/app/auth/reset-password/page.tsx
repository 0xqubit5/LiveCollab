import ResetPasswordCard from "@/components/auth/ResetPasswordCard";

export const dynamic = "force-dynamic";

function firstParam(value: string | string[] | undefined): string | null {
  if (!value) return null;
  return Array.isArray(value) ? value[0] || null : value;
}

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const resolved = await searchParams;
  const token = firstParam(resolved.token);
  const tokenError = firstParam(resolved.error);

  return <ResetPasswordCard token={token} tokenError={tokenError} />;
}
