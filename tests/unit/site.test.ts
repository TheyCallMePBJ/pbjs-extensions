// SPDX-FileCopyrightText: 2026 TheyCallMePBJ
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { CloudflareError } from "@paperback/types";
import { afterEach, expect, test, vi } from "vitest";

import { encodeImageUrl, Site } from "../../src/shared/site";

afterEach(() => vi.unstubAllGlobals());

test("encodes only what is needed in image URLs", () => {
  expect(encodeImageUrl(" https://a.b/It’s a 100%20Test #1.webp?v=1 ")).toBe(
    "https://a.b/It%E2%80%99s%20a%20100%20Test%20%231.webp?v=1",
  );
  expect(encodeImageUrl(undefined)).toBe("");
});

test("adds headers, saves Cloudflare cookies, and reports failures", async () => {
  const site = new Site("https://example.com", 10);
  site.registerInterceptors();
  site.saveCloudflareCookies(
    ["cf_clearance", "other"].map((name) => ({
      name,
      value: "value",
      domain: "example.com",
      expires: new Date(Date.now() + 60_000),
    })),
  );
  const fetch = vi.fn(async (_url: string, _options: RequestInit) => new Response("body"));
  vi.stubGlobal("fetch", fetch);

  // The app makes the image requests itself, which also need the referer
  await Application.scheduleRequest({ url: "https://example.com/1.webp", method: "GET" });
  expect(fetch.mock.calls[0]![1].headers).toMatchObject({
    referer: "https://example.com/",
    "user-agent": expect.any(String),
    Cookie: "cf_clearance=value;",
  });
  expect(await site.get("https://example.com/")).toBe("body");

  fetch.mockImplementation(async () => new Response("", { status: 500 }));
  await expect(site.get("https://example.com/")).rejects.toThrow("failed with status 500");

  fetch.mockImplementation(
    async () => new Response("", { status: 403, headers: { "CF-Mitigated": "challenge" } }),
  );
  await expect(site.get("https://example.com/")).rejects.toBeInstanceOf(CloudflareError);
});
