import { createHash, createHmac, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";

export type StorageProvider = "local" | "s3";

export interface ObjectStorage {
  readonly provider: StorageProvider;
  putObject(key: string, data: Uint8Array | string, contentType?: string): Promise<void>;
  getObject(key: string): Promise<Uint8Array | null>;
  deleteObject(key: string): Promise<void>;
}

interface S3Config {
  bucket: string;
  region: string;
  endpoint?: string;
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle: boolean;
  keyPrefix: string;
}

const DEFAULT_LOCAL_STORAGE_DIR = path.join(process.cwd(), ".data", "storage");
const REQUEST_TIMEOUT_MS = 15_000;
const EMPTY_BYTES = Buffer.alloc(0);
const EMPTY_SHA256 = sha256Hex(EMPTY_BYTES);

const globalForStorage = globalThis as unknown as {
  liveCollabStorageCache?: { key: string; storage: ObjectStorage };
};

function firstNonEmpty(...values: Array<string | undefined>): string | undefined {
  for (const value of values) {
    const trimmed = value?.trim();
    if (trimmed) {
      return trimmed;
    }
  }
  return undefined;
}

export function resolveLocalStorageDir(env: NodeJS.ProcessEnv = process.env): string {
  const explicit = env.LOCAL_STORAGE_DIR?.trim();
  if (explicit) {
    return explicit;
  }
  const railwayVolume = env.RAILWAY_VOLUME_MOUNT_PATH?.trim();
  if (railwayVolume) {
    return path.join(railwayVolume, "storage");
  }
  return DEFAULT_LOCAL_STORAGE_DIR;
}

function hasS3Credentials(env: NodeJS.ProcessEnv): boolean {
  return Boolean(
    firstNonEmpty(env.S3_BUCKET, env.BUCKET) &&
      firstNonEmpty(env.S3_ACCESS_KEY_ID, env.ACCESS_KEY_ID) &&
      firstNonEmpty(env.S3_SECRET_ACCESS_KEY, env.SECRET_ACCESS_KEY)
  );
}

export function resolveStorageProvider(
  env: NodeJS.ProcessEnv = process.env
): StorageProvider {
  const explicit = env.STORAGE_PROVIDER?.trim().toLowerCase();
  if (explicit) {
    if (explicit === "local" || explicit === "s3") {
      return explicit;
    }
    throw new Error(
      `Invalid STORAGE_PROVIDER "${env.STORAGE_PROVIDER}". Expected "local" or "s3".`
    );
  }

  if (hasS3Credentials(env)) {
    return "s3";
  }

  if (env.NODE_ENV === "production") {
    throw new Error(
      "No cloud storage configured for production. Set S3_BUCKET, S3_ACCESS_KEY_ID, and S3_SECRET_ACCESS_KEY (or set STORAGE_PROVIDER=local explicitly)."
    );
  }

  return "local";
}

function normalizeStorageKey(rawKey: string): string {
  const trimmed = rawKey.trim();
  if (!trimmed || trimmed.includes("\0") || trimmed.includes("\\") || trimmed.startsWith("/")) {
    throw new Error(`Invalid storage key "${rawKey}".`);
  }

  const segments = trimmed.split("/");
  if (segments.some((seg) => !seg || seg === "." || seg === "..")) {
    throw new Error(`Invalid storage key "${rawKey}".`);
  }

  return segments.join("/");
}

function resolveLocalPath(baseDir: string, rawKey: string): string {
  const safeKey = normalizeStorageKey(rawKey);
  const resolvedBase = path.resolve(baseDir);
  const target = path.resolve(resolvedBase, safeKey);
  if (target !== resolvedBase && !target.startsWith(`${resolvedBase}${path.sep}`)) {
    throw new Error(`Storage key "${rawKey}" escapes base directory.`);
  }
  return target;
}

function createLocalStorage(baseDir: string): ObjectStorage {
  return {
    provider: "local",
    async putObject(key, data) {
      const target = resolveLocalPath(baseDir, key);
      const dir = path.dirname(target);
      const tempTarget = `${target}.${process.pid}.${randomUUID()}.tmp`;
      const payload =
        typeof data === "string"
          ? data
          : Buffer.from(data.buffer, data.byteOffset, data.byteLength);

      try {
        try {
          await writeFile(tempTarget, payload);
        } catch (err) {
          if ((err as NodeJS.ErrnoException).code !== "ENOENT") {
            throw err;
          }
          await mkdir(dir, { recursive: true });
          await writeFile(tempTarget, payload);
        }
        await rename(tempTarget, target);
      } catch (err) {
        await rm(tempTarget, { force: true }).catch(() => {});
        throw err;
      }
    },
    async getObject(key) {
      const target = resolveLocalPath(baseDir, key);
      try {
        const buffer = await readFile(target);
        return new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code === "ENOENT") {
          return null;
        }
        throw err;
      }
    },
    async deleteObject(key) {
      const target = resolveLocalPath(baseDir, key);
      await rm(target, { force: true });
    },
  };
}

function readS3Config(env: NodeJS.ProcessEnv): S3Config {
  const bucket = firstNonEmpty(env.S3_BUCKET, env.BUCKET);
  const accessKeyId = firstNonEmpty(env.S3_ACCESS_KEY_ID, env.ACCESS_KEY_ID);
  const secretAccessKey = firstNonEmpty(env.S3_SECRET_ACCESS_KEY, env.SECRET_ACCESS_KEY);
  if (!bucket || !accessKeyId || !secretAccessKey) {
    throw new Error(
      "Missing S3 configuration. Set S3_BUCKET, S3_ACCESS_KEY_ID, and S3_SECRET_ACCESS_KEY (or Railway Bucket BUCKET, ACCESS_KEY_ID, and SECRET_ACCESS_KEY)."
    );
  }

  const endpoint = firstNonEmpty(env.S3_ENDPOINT, env.ENDPOINT);
  const region =
    firstNonEmpty(env.S3_REGION, env.REGION) || (endpoint ? "auto" : "us-east-1");
  const explicitPathStyle = env.S3_FORCE_PATH_STYLE?.trim().toLowerCase();
  const forcePathStyle = explicitPathStyle
    ? explicitPathStyle === "true"
    : Boolean(endpoint);
  const keyPrefix = env.S3_KEY_PREFIX?.trim().replace(/^\/+|\/+$/g, "") || "";

  return {
    bucket,
    region,
    endpoint,
    accessKeyId,
    secretAccessKey,
    forcePathStyle,
    keyPrefix,
  };
}

function encodeRfc3986(value: string): string {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`
  );
}

function buildS3ObjectUrl(
  config: S3Config,
  safeKey: string,
  parsedEndpoint?: URL
): URL {
  const prefixedKey = config.keyPrefix ? `${config.keyPrefix}/${safeKey}` : safeKey;
  const encodedKey = prefixedKey.split("/").map(encodeRfc3986).join("/");

  if (parsedEndpoint) {
    const url = new URL(parsedEndpoint);
    const basePath = url.pathname.replace(/\/+$/g, "");
    if (config.forcePathStyle) {
      url.pathname = `${basePath}/${encodeRfc3986(config.bucket)}/${encodedKey}`;
    } else {
      url.hostname = `${config.bucket}.${url.hostname}`;
      url.pathname = `${basePath}/${encodedKey}`;
    }
    return url;
  }

  const host = config.forcePathStyle
    ? `s3.${config.region}.amazonaws.com`
    : `${config.bucket}.s3.${config.region}.amazonaws.com`;
  const pathname = config.forcePathStyle
    ? `/${encodeRfc3986(config.bucket)}/${encodedKey}`
    : `/${encodedKey}`;
  return new URL(`https://${host}${pathname}`);
}

function sha256Hex(data: Uint8Array | string): string {
  return createHash("sha256").update(data).digest("hex");
}

function hmacSha256(key: Uint8Array | string, data: string): Buffer {
  return createHmac("sha256", key).update(data).digest();
}

function buildCanonicalQueryString(searchParams: URLSearchParams): string {
  if (searchParams.size === 0) {
    return "";
  }
  return Array.from(searchParams.entries())
    .map(([k, v]) => [encodeRfc3986(k), encodeRfc3986(v)] as const)
    .sort(([ak, av], [bk, bv]) => (ak === bk ? av.localeCompare(bv) : ak.localeCompare(bk)))
    .map(([k, v]) => `${k}=${v}`)
    .join("&");
}

function cancelBody(response: Response): void {
  void response.body?.cancel().catch(() => {});
}

function createSigningKeyGetter(secretAccessKey: string, region: string) {
  let cachedDateStamp = "";
  let cachedKey: Buffer | undefined;

  return (dateStamp: string): Buffer => {
    if (cachedKey && cachedDateStamp === dateStamp) {
      return cachedKey;
    }
    const kDate = hmacSha256(`AWS4${secretAccessKey}`, dateStamp);
    const kRegion = hmacSha256(kDate, region);
    const kService = hmacSha256(kRegion, "s3");
    cachedKey = hmacSha256(kService, "aws4_request");
    cachedDateStamp = dateStamp;
    return cachedKey;
  };
}

function signS3Request(
  config: S3Config,
  method: "GET" | "PUT" | "DELETE",
  url: URL,
  body: Buffer,
  getSigningKey: (dateStamp: string) => Buffer,
  contentType?: string,
  now: Date = new Date()
): Record<string, string> {
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = body.byteLength === 0 ? EMPTY_SHA256 : sha256Hex(body);

  const canonicalHeaders = contentType
    ? `content-type:${contentType.trim()}\nhost:${url.host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${amzDate}\n`
    : `host:${url.host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${amzDate}\n`;
  const signedHeaders = contentType
    ? "content-type;host;x-amz-content-sha256;x-amz-date"
    : "host;x-amz-content-sha256;x-amz-date";

  const canonicalRequest = [
    method,
    url.pathname || "/",
    buildCanonicalQueryString(url.searchParams),
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const credentialScope = `${dateStamp}/${config.region}/s3/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const signature = createHmac("sha256", getSigningKey(dateStamp))
    .update(stringToSign)
    .digest("hex");

  const requestHeaders: Record<string, string> = {
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
    Authorization: `AWS4-HMAC-SHA256 Credential=${config.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
  if (contentType) {
    requestHeaders["content-type"] = contentType;
  }
  return requestHeaders;
}

function toBodyInit(body: Buffer): Uint8Array<ArrayBuffer> {
  if (body.buffer instanceof ArrayBuffer) {
    return new Uint8Array(body.buffer, body.byteOffset, body.byteLength);
  }
  return Uint8Array.from(body);
}

function createS3Storage(config: S3Config): ObjectStorage {
  const parsedEndpoint = config.endpoint ? new URL(config.endpoint) : undefined;
  const getSigningKey = createSigningKeyGetter(config.secretAccessKey, config.region);

  const send = async (
    method: "GET" | "PUT" | "DELETE",
    key: string,
    data?: Uint8Array | string,
    contentType?: string
  ): Promise<Response> => {
    const safeKey = normalizeStorageKey(key);
    const url = buildS3ObjectUrl(config, safeKey, parsedEndpoint);
    const body =
      data === undefined
        ? EMPTY_BYTES
        : typeof data === "string"
          ? Buffer.from(data, "utf8")
          : Buffer.from(data.buffer, data.byteOffset, data.byteLength);
    const headers = signS3Request(config, method, url, body, getSigningKey, contentType);

    return fetch(url, {
      method,
      headers,
      ...(method === "PUT" ? { body: toBodyInit(body) } : {}),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  };

  return {
    provider: "s3",
    async putObject(key, data, contentType = "application/octet-stream") {
      const response = await send("PUT", key, data, contentType);
      cancelBody(response);
      if (!response.ok) {
        throw new Error(`S3 putObject failed with status ${response.status}.`);
      }
    },
    async getObject(key) {
      const response = await send("GET", key);
      if (response.status === 404) {
        cancelBody(response);
        return null;
      }
      if (!response.ok) {
        cancelBody(response);
        throw new Error(`S3 getObject failed with status ${response.status}.`);
      }
      return new Uint8Array(await response.arrayBuffer());
    },
    async deleteObject(key) {
      const response = await send("DELETE", key);
      cancelBody(response);
      if (response.status === 404) {
        return;
      }
      if (!response.ok) {
        throw new Error(`S3 deleteObject failed with status ${response.status}.`);
      }
    },
  };
}

export function getStorage(env: NodeJS.ProcessEnv = process.env): ObjectStorage {
  const provider = resolveStorageProvider(env);
  if (provider === "s3") {
    const config = readS3Config(env);
    const cacheKey = sha256Hex(
      JSON.stringify([
        "s3",
        config.bucket,
        config.region,
        config.endpoint ?? "",
        config.accessKeyId,
        config.secretAccessKey,
        config.forcePathStyle,
        config.keyPrefix,
      ])
    );
    const cached = globalForStorage.liveCollabStorageCache;
    if (cached && cached.key === cacheKey) {
      return cached.storage;
    }
    const storage = createS3Storage(config);
    globalForStorage.liveCollabStorageCache = { key: cacheKey, storage };
    return storage;
  }

  const baseDir = resolveLocalStorageDir(env);
  const cacheKey = sha256Hex(JSON.stringify(["local", baseDir]));
  const cached = globalForStorage.liveCollabStorageCache;
  if (cached && cached.key === cacheKey) {
    return cached.storage;
  }
  const storage = createLocalStorage(baseDir);
  globalForStorage.liveCollabStorageCache = { key: cacheKey, storage };
  return storage;
}
