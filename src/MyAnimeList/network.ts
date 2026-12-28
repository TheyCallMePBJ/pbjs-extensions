// SPDX-FileCopyrightText: 2023 Netsky
// SPDX-FileCopyrightText: 2026 TheyCallMePBJ
//
// SPDX-License-Identifier: GPL-3.0-or-later

import { BasicRateLimiter, type Request } from "@paperback/types";

import { CLIENT_ID, TOKEN_URL, type Session, type TokenResponse } from "./models";

export const rateLimiter = new BasicRateLimiter("rateLimiter", {
  numberOfRequests: 3,
  bufferInterval: 1,
  ignoreImages: true,
});

const SESSION_KEY = "token_data";
const DEFAULT_TOKEN_LIFETIME = 31 * 24 * 60 * 60;
const SESSION_EXPIRED = "Your MyAnimeList session expired, log in again in the extension settings";

export function getSession(): Session | undefined {
  return (Application.getSecureState(SESSION_KEY) as Session | null | undefined) ?? undefined;
}

export function setSession(session: Session | undefined): void {
  Application.setSecureState(session ?? null, SESSION_KEY);
}

export function formEncode(values: Record<string, string | number | boolean | undefined>): string {
  return Object.entries(values)
    .flatMap(([key, value]) =>
      value === undefined ? [] : [`${encodeURIComponent(key)}=${encodeURIComponent(value)}`],
    )
    .join("&");
}

type TokenPayload = { exp?: number; iat?: number };

// The access tokens are JWTs, while the refresh tokens aren't
function parseTokenPayload(token: string): TokenPayload | undefined {
  const [, payload, signature] = token.split(".");
  if (!payload || !signature) return undefined;

  try {
    const base64 = payload.replaceAll("-", "+").replaceAll("_", "/");
    const json = Application.base64Decode(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));
    return typeof json === "string" ? (JSON.parse(json) as TokenPayload) : undefined;
  } catch {
    return undefined;
  }
}

function createSession(accessToken: string, refreshToken?: string, lifetime?: number): Session {
  return {
    access_token: accessToken,
    refresh_token: refreshToken,
    expires_in:
      parseTokenPayload(accessToken)?.exp ??
      Math.floor(Date.now() / 1000) + (lifetime ?? DEFAULT_TOKEN_LIFETIME),
  };
}

/**
 * Saves the tokens of a login. The types and the 0.8 app disagree on the order in which the app
 * passes the tokens, so this recognises the access token instead of relying on the order.
 */
export function saveLogin(first: string, second?: string): void {
  const isSecondAccessToken = second !== undefined && parseTokenPayload(second) !== undefined;
  setSession(
    isSecondAccessToken && parseTokenPayload(first) === undefined
      ? createSession(second, first)
      : createSession(first, second),
  );
}

// The refresh token is valid for about as long as the access token. Refreshing halfway gives the
// longest time in which the app doesn't have to be opened to stay logged in.
function shouldRefresh(session: Session): boolean {
  const { iat, exp } = parseTokenPayload(session.access_token) ?? {};
  const lifetime = iat && exp ? exp - iat : DEFAULT_TOKEN_LIFETIME;

  return Date.now() / 1000 > session.expires_in - lifetime / 2;
}

function isExpired(session: Session): boolean {
  return Date.now() / 1000 >= session.expires_in;
}

async function sendRequest(request: Request): Promise<{ status: number; body: string }> {
  const [response, buffer] = await Application.scheduleRequest(request);
  return { status: response.status, body: Application.arrayBufferToUTF8String(buffer) };
}

let runningRefresh: Promise<Session> | undefined;

// Multiple requests can need a new token at the same time, while a refresh token works only once
function refreshSession(session: Session): Promise<Session> {
  runningRefresh ??= requestNewSession(session).finally(() => {
    runningRefresh = undefined;
  });
  return runningRefresh;
}

async function requestNewSession({ refresh_token }: Session): Promise<Session> {
  if (!refresh_token) {
    setSession(undefined);
    throw new Error(SESSION_EXPIRED);
  }

  const { status, body } = await sendRequest({
    url: TOKEN_URL,
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: formEncode({ client_id: CLIENT_ID, grant_type: "refresh_token", refresh_token }),
  });
  if (status === 400 || status === 401) {
    // The refresh token is not accepted anymore, so only a new login helps
    setSession(undefined);
    throw new Error(SESSION_EXPIRED);
  }
  if (status !== 200) throw new Error(`Refreshing the MyAnimeList session failed (${status})`);

  const tokens = JSON.parse(body) as TokenResponse;
  if (!tokens.access_token) throw new Error("MyAnimeList did not return a new access token");

  const session = createSession(
    tokens.access_token,
    tokens.refresh_token ?? refresh_token,
    tokens.expires_in,
  );
  setSession(session);
  return session;
}

async function getValidSession(): Promise<Session | undefined> {
  const session = getSession();
  if (!session || !shouldRefresh(session)) return session;

  try {
    return await refreshSession(session);
  } catch (error) {
    // The current token still works when MyAnimeList is temporarily unable to refresh it
    if (getSession() && !isExpired(session)) return session;
    throw error;
  }
}

/** Sends a request to the API, as the user when they are logged in. Returns the response body. */
export async function makeRequest(request: Request): Promise<string> {
  const send = (session: Session | undefined) =>
    sendRequest({
      ...request,
      headers: {
        ...request.headers,
        accept: "application/json",
        ...(session
          ? { authorization: `Bearer ${session.access_token}` }
          : { "x-mal-client-id": CLIENT_ID }),
      },
    });

  const session = await getValidSession();
  let response = await send(session);
  if (response.status === 401 && session) {
    // The token was revoked before it expired. Another request may have already refreshed it.
    const current = getSession();
    response = await send(
      current && current.access_token !== session.access_token
        ? current
        : await refreshSession(session),
    );
  }

  if (response.status < 200 || response.status >= 300) {
    throw new Error(`MyAnimeList returned an error (${response.status}): ${response.body}`);
  }
  return response.body;
}

export function requireLogin(): void {
  if (!getSession()) {
    throw new Error("You are not logged in to MyAnimeList, log in through the extension settings");
  }
}
