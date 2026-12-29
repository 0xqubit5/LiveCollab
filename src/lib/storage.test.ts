// @vitest-environment node
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getStorage, resolveLocalStorageDir, resolveStorageProvider } from "@/lib/storage";

const tempDirs: string[] = [];

function makeTempStorageDir(): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), "livecollab-storage-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  vi.restoreAllMocks();
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe("resolveStorageProvider", () => {
  it("defaults to local storage in development when S3 vars are unset", () => {
    expect(resolveStorageProvider({ NODE_ENV: "development" })).toBe("local");
  });

  it("auto-selects s3 when bucket and credentials are provided", () => {
    expect(
      resolveStorageProvider({
        NODE_ENV: "development",
        S3_BUCKET: "my-bucket",
        S3_ACCESS_KEY_ID: "key",
        S3_SECRET_ACCESS_KEY: "secret",
      })
    ).toBe("s3");
  });

  it("fails fast in production without S3 credentials unless local is explicit", () => {
    expect(() => resolveStorageProvider({ NODE_ENV: "production" })).toThrow(
      /No cloud storage configured for production/
    );
    expect(
      resolveStorageProvider({ NODE_ENV: "production", STORAGE_PROVIDER: "local" })
    ).toBe("local");
  });

  it("rejects invalid STORAGE_PROVIDER values", () => {
    expect(() =>
      resolveStorageProvider({ NODE_ENV: "development", STORAGE_PROVIDER: "ftp" })
    ).toThrow(/Invalid STORAGE_PROVIDER/);
  });

  it("supports Railway Volume and Bucket environment variables", () => {
    expect(
      resolveLocalStorageDir({
        NODE_ENV: "production",
        RAILWAY_VOLUME_MOUNT_PATH: "/data",
      })
    ).toBe(path.join("/data", "storage"));

    expect(
      resolveLocalStorageDir({
        NODE_ENV: "production",
        RAILWAY_VOLUME_MOUNT_PATH: "/data",
        LOCAL_STORAGE_DIR: "/custom/dir",
      })
    ).toBe("/custom/dir");

    expect(
      resolveStorageProvider({
        NODE_ENV: "production",
        BUCKET: "railway-bucket",
        ACCESS_KEY_ID: "rk",
        SECRET_ACCESS_KEY: "rs",
      })
    ).toBe("s3");
  });

  it("caches storage instances for identical configuration", () => {
    const dir = makeTempStorageDir();
    const env: NodeJS.ProcessEnv = {
      NODE_ENV: "development",
      LOCAL_STORAGE_DIR: dir,
    };
    expect(getStorage(env)).toBe(getStorage({ ...env }));
  });
});

describe("local object storage", () => {
  it("stores, reads, returns null for missing objects, and deletes idempotently", async () => {
    const storage = getStorage({
      NODE_ENV: "development",
      LOCAL_STORAGE_DIR: makeTempStorageDir(),
    });

    expect(storage.provider).toBe("local");
    await storage.putObject("rooms/abc/main.js", "console.log('hi');", "text/javascript");
    const data = await storage.getObject("rooms/abc/main.js");
    expect(new TextDecoder().decode(data!)).toBe("console.log('hi');");

    await storage.deleteObject("rooms/abc/main.js");
    expect(await storage.getObject("rooms/abc/main.js")).toBeNull();
    await expect(storage.deleteObject("rooms/abc/main.js")).resolves.toBeUndefined();
  });

  it("rejects path traversal and invalid keys", async () => {
    const storage = getStorage({
      NODE_ENV: "development",
      LOCAL_STORAGE_DIR: makeTempStorageDir(),
    });

    await expect(storage.putObject("../escape.txt", "nope")).rejects.toThrow(/Invalid storage key/);
    await expect(storage.getObject("/absolute.txt")).rejects.toThrow(/Invalid storage key/);
    await expect(storage.deleteObject("a\\b.txt")).rejects.toThrow(/Invalid storage key/);
  });
});

describe("s3 object storage", () => {
  const s3Env: NodeJS.ProcessEnv = {
    NODE_ENV: "production",
    STORAGE_PROVIDER: "s3",
    S3_BUCKET: "livecollab-prod",
    S3_REGION: "auto",
    S3_ENDPOINT: "https://acct.r2.cloudflarestorage.com",
    S3_ACCESS_KEY_ID: "AKIA_TEST",
    S3_SECRET_ACCESS_KEY: "SECRET_TEST",
    S3_KEY_PREFIX: "uploads",
  };

  it("signs PUT, GET, and DELETE requests with AWS SigV4 against custom S3 endpoint", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(null, { status: 200 }))
      .mockResolvedValueOnce(new Response("hello cloud", { status: 200 }))
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    const storage = getStorage(s3Env);
    expect(storage.provider).toBe("s3");

    await storage.putObject("rooms/1/file.txt", "hello cloud", "text/plain");
    const fetched = await storage.getObject("rooms/1/file.txt");
    expect(new TextDecoder().decode(fetched!)).toBe("hello cloud");
    expect(await storage.getObject("rooms/1/missing.txt")).toBeNull();
    await storage.deleteObject("rooms/1/file.txt");

    expect(fetchMock).toHaveBeenCalledTimes(4);
    const [putUrl, putInit] = fetchMock.mock.calls[0];
    expect(String(putUrl)).toBe(
      "https://acct.r2.cloudflarestorage.com/livecollab-prod/uploads/rooms/1/file.txt"
    );
    expect(putInit?.method).toBe("PUT");
    const putHeaders = putInit?.headers as Record<string, string>;
    expect(putHeaders.Authorization).toMatch(
      /^AWS4-HMAC-SHA256 Credential=AKIA_TEST\/\d{8}\/auto\/s3\/aws4_request, SignedHeaders=content-type;host;x-amz-content-sha256;x-amz-date, Signature=[0-9a-f]{64}$/
    );
  });

  it("uses virtual-hosted URLs for standard AWS S3 and surfaces HTTP errors", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(null, { status: 403 }));

    const storage = getStorage({
      NODE_ENV: "production",
      S3_BUCKET: "aws-bucket",
      S3_REGION: "eu-west-1",
      S3_ACCESS_KEY_ID: "key",
      S3_SECRET_ACCESS_KEY: "secret",
    });

    await expect(storage.getObject("secret.txt")).rejects.toThrow(
      /S3 getObject failed with status 403/
    );
    expect(String(fetchMock.mock.calls[0][0])).toBe(
      "https://aws-bucket.s3.eu-west-1.amazonaws.com/secret.txt"
    );
  });

  it("uses Railway Bucket fallback variables with virtual-hosted URL when S3_FORCE_PATH_STYLE=false", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(null, { status: 200 }));

    const storage = getStorage({
      NODE_ENV: "production",
      BUCKET: "livecollab-bucket",
      REGION: "auto",
      ENDPOINT: "https://t3.storageapi.dev",
      ACCESS_KEY_ID: "KEY",
      SECRET_ACCESS_KEY: "SECRET",
      S3_FORCE_PATH_STYLE: "false",
    });

    await storage.putObject("rooms/r1/main.js", "console.log(1);", "text/javascript");
    expect(String(fetchMock.mock.calls[0][0])).toBe(
      "https://livecollab-bucket.t3.storageapi.dev/rooms/r1/main.js"
    );
  });
});
