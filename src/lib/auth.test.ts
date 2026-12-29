// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  getConfiguredSocialProviders,
  resolveAuthBaseUrl,
  resolveTrustedOrigins,
} from "@/lib/auth";

describe("resolveAuthBaseUrl", () => {
  it("prefers explicit BETTER_AUTH_URL and strips path/trailing slash", () => {
    expect(
      resolveAuthBaseUrl({
        NODE_ENV: "production",
        BETTER_AUTH_URL: "https://custom.example.com/auth/",
        RENDER_EXTERNAL_URL: "https://livecollab.onrender.com",
        RAILWAY_PUBLIC_DOMAIN: "livecollab-production.up.railway.app",
      })
    ).toBe("https://custom.example.com");
  });

  it("falls back to RENDER_EXTERNAL_URL when BETTER_AUTH_URL is unset", () => {
    expect(
      resolveAuthBaseUrl({
        NODE_ENV: "production",
        RENDER_EXTERNAL_URL: "https://livecollab.onrender.com/",
      })
    ).toBe("https://livecollab.onrender.com");
  });

  it("falls back to https://RAILWAY_PUBLIC_DOMAIN when BETTER_AUTH_URL and RENDER_EXTERNAL_URL are unset", () => {
    expect(
      resolveAuthBaseUrl({
        NODE_ENV: "production",
        RAILWAY_PUBLIC_DOMAIN: "livecollab-production.up.railway.app",
      })
    ).toBe("https://livecollab-production.up.railway.app");
  });

  it("defaults to localhost:3000 when no deployment URL is set", () => {
    expect(resolveAuthBaseUrl({ NODE_ENV: "development" })).toBe(
      "http://localhost:3000"
    );
  });
});

describe("resolveTrustedOrigins", () => {
  it("includes baseURL, Render, Railway, and extra TRUSTED_ORIGINS without duplicates in production", () => {
    expect(
      resolveTrustedOrigins({
        NODE_ENV: "production",
        BETTER_AUTH_URL: "https://livecollab-production.up.railway.app",
        RAILWAY_PUBLIC_DOMAIN: "livecollab-production.up.railway.app",
        RENDER_EXTERNAL_URL: "https://livecollab.onrender.com",
        TRUSTED_ORIGINS: " https://app.example.com , https://*.preview.example.com ",
      })
    ).toEqual([
      "https://livecollab-production.up.railway.app",
      "https://livecollab.onrender.com",
      "https://app.example.com",
      "https://*.preview.example.com",
    ]);
  });

  it("adds localhost wildcards only outside production", () => {
    expect(resolveTrustedOrigins({ NODE_ENV: "development" })).toEqual([
      "http://localhost:3000",
      "http://localhost:*",
      "http://127.0.0.1:*",
    ]);
  });
});

describe("getConfiguredSocialProviders", () => {
  it("reports providers only when both client ID and secret are set", () => {
    expect(
      getConfiguredSocialProviders({
        NODE_ENV: "production",
        GOOGLE_CLIENT_ID: "gid",
        GOOGLE_CLIENT_SECRET: "gsecret",
        GITHUB_CLIENT_ID: "only-id",
      })
    ).toEqual({ google: true, github: false });
  });
});
