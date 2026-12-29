import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import AdminDashboard from "@/components/admin/AdminDashboard";
import { ensureAuthSchema, getAuth } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  let session = null;

  try {
    await ensureAuthSchema();
    session = await getAuth().api.getSession({
      headers: await headers(),
    });
  } catch (err) {
    console.error("[AdminPage] Failed to load session:", err);
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#050505] px-4 text-zinc-100 light:bg-[#f6efe2] light:text-[#2b1d14]">
        <div className="w-full max-w-md rounded-2xl border border-white/10 bg-zinc-900/75 p-8 text-center shadow-2xl light:border-[#5c3d2e]/20 light:bg-[#fbf6ec]/95 light:shadow-[#4a2e1b]/15 backdrop-blur-xl">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-red-500/25 bg-red-500/10 text-red-400 light:border-[#9c3a2b]/25 light:bg-[#9c3a2b]/10 light:text-[#8c3224]">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-bold text-balance text-white light:text-[#2b1d14]">
            Service Unavailable
          </h1>
          <p className="mt-2 text-sm text-zinc-400 light:text-[#5c4332]">
            Authentication service is temporarily unavailable. Check your
            database connection and try again.
          </p>
          <Link
            href="/"
            className="mt-6 inline-flex h-10 items-center justify-center rounded-xl bg-indigo-600 px-5 text-sm font-semibold text-white transition-colors hover:bg-indigo-500 light:bg-[#6f4528] light:text-[#fbf6ec] light:hover:bg-[#56331c]"
          >
            Return home
          </Link>
        </div>
      </div>
    );
  }

  if (!session) {
    redirect("/auth?callbackURL=/admin");
  }

  if (session.user.role !== "admin") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#050505] px-4 text-zinc-100 light:bg-[#f6efe2] light:text-[#2b1d14]">
        <div className="w-full max-w-md rounded-2xl border border-white/10 bg-zinc-900/75 p-8 text-center shadow-2xl light:border-[#5c3d2e]/20 light:bg-[#fbf6ec]/95 light:shadow-[#4a2e1b]/15 backdrop-blur-xl">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-red-500/25 bg-red-500/10 text-red-400 light:border-[#9c3a2b]/25 light:bg-[#9c3a2b]/10 light:text-[#8c3224]">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-bold text-balance text-white light:text-[#2b1d14]">Access Denied</h1>
          <p className="mt-2 text-sm text-zinc-400 light:text-[#5c4332]">
            Your account does not have administrator permissions to view this
            dashboard.
          </p>
          <Link
            href="/"
            className="mt-6 inline-flex h-10 items-center justify-center rounded-xl bg-indigo-600 px-5 text-sm font-semibold text-white transition-colors hover:bg-indigo-500 light:bg-[#6f4528] light:text-[#fbf6ec] light:hover:bg-[#56331c]"
          >
            Return home
          </Link>
        </div>
      </div>
    );
  }

  return (
    <AdminDashboard
      currentUser={{
        id: session.user.id,
        name: session.user.name,
        email: session.user.email,
      }}
    />
  );
}
