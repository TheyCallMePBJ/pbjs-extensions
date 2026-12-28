// SPDX-FileCopyrightText: 2026 TheyCallMePBJ
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
  BasicRateLimiter,
  CloudflareError,
  CookieStorageInterceptor,
  PaperbackInterceptor,
  type Cookie,
  type Request,
  type Response,
} from "@paperback/types";

export type PageMetadata = { page: number };

// Adds the headers the websites expect, also on the image requests the app makes
class HeaderInterceptor extends PaperbackInterceptor {
  constructor(private readonly domain: string) {
    super("headers");
  }

  override async interceptRequest(request: Request): Promise<Request> {
    return {
      ...request,
      headers: {
        ...request.headers,
        referer: `${this.domain}/`,
        "user-agent": await Application.getDefaultUserAgent(),
      },
    };
  }

  override async interceptResponse(
    _request: Request,
    _response: Response,
    data: ArrayBuffer,
  ): Promise<ArrayBuffer> {
    return data;
  }
}

function getHeader(response: Response, name: string): string | undefined {
  const key = Object.keys(response.headers).find((header) => header.toLowerCase() === name);
  return key === undefined ? undefined : response.headers[key];
}

/** Everything a source needs to talk to its website: rate limit, headers, cookies, Cloudflare. */
export class Site {
  private readonly rateLimiter: BasicRateLimiter;
  private readonly cookieStorage = new CookieStorageInterceptor({ storage: "stateManager" });
  private readonly headers: HeaderInterceptor;

  constructor(
    readonly domain: string,
    requestsPerSecond: number,
  ) {
    this.rateLimiter = new BasicRateLimiter("rateLimiter", {
      numberOfRequests: requestsPerSecond,
      bufferInterval: 1,
      ignoreImages: true,
    });
    this.headers = new HeaderInterceptor(domain);
  }

  registerInterceptors(): void {
    this.rateLimiter.registerInterceptor();
    this.cookieStorage.registerInterceptor();
    this.headers.registerInterceptor();
  }

  saveCloudflareCookies(cookies: Cookie[]): void {
    for (const cookie of cookies) {
      if (/^_{0,2}cf/.test(cookie.name)) this.cookieStorage.setCookie(cookie);
    }
  }

  /** Returns the response body, and throws when the request did not succeed. */
  async get(url: string): Promise<string> {
    const [response, buffer] = await Application.scheduleRequest({ url, method: "GET" });

    if (getHeader(response, "cf-mitigated") === "challenge") {
      // The app shows a banner for this error, which opens the page to solve the challenge
      throw new CloudflareError({
        url: this.domain,
        method: "GET",
        headers: { "user-agent": await Application.getDefaultUserAgent() },
      });
    }
    if (response.status < 200 || response.status >= 300) {
      throw new Error(`Request to ${url} failed with status ${response.status}`);
    }

    return Application.arrayBufferToUTF8String(buffer);
  }
}

/**
 * Encodes the characters that are not allowed in a URL, without touching the ones that are already
 * encoded. Websites link to images with spaces and Unicode characters in their name.
 */
export function encodeImageUrl(url: string | undefined): string {
  return (url ?? "")
    .trim()
    .replace(/[^\x21-\x7e]+/g, encodeURIComponent)
    .replaceAll("#", "%23");
}
