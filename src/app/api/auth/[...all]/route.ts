import { toNextJsHandler } from "better-auth/next-js";
import { ensureAuthSchema, getAuth } from "@/lib/auth";

export async function GET(request: Request) {
  await ensureAuthSchema();
  return toNextJsHandler(getAuth()).GET(request);
}

export async function POST(request: Request) {
  await ensureAuthSchema();
  return toNextJsHandler(getAuth()).POST(request);
}
