// SPDX-FileCopyrightText: 2026 TheyCallMePBJ
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Request, TrackedMangaChapterReadAction } from "@paperback/types";
import { vi } from "vitest";

export type MockResponse = { status?: number; body?: unknown };

/** Replaces the network, and returns the requests that were made. */
export function mockRequests(handler: (request: Request) => MockResponse): Request[] {
  const requests: Request[] = [];
  vi.spyOn(Application, "scheduleRequest").mockImplementation(async (request) => {
    requests.push(request);
    const { status = 200, body = {} } = handler(request);
    const data = new TextEncoder().encode(typeof body === "string" ? body : JSON.stringify(body));
    return [{ url: request.url, headers: {}, status, cookies: [] }, data.buffer as ArrayBuffer];
  });
  return requests;
}

/** An access token like the ones of MyAnimeList and AniList, with URL-safe base64. */
export function createToken(issuedDaysAgo: number, lifetimeInDays = 31): string {
  const iat = Math.floor(Date.now() / 1000) - issuedDaysAgo * 86_400;
  const payload = { sub: "1", iat, exp: iat + lifetimeInDays * 86_400, text: "??>>~~" };
  return `header.${Buffer.from(JSON.stringify(payload)).toString("base64url")}.signature`;
}

export function readAction(
  id: string,
  mangaId: string,
  chapterNum: number,
  chapterVolume?: number,
): TrackedMangaChapterReadAction {
  return {
    id,
    sourceManga: { mangaId } as TrackedMangaChapterReadAction["sourceManga"],
    chapterId: String(chapterNum),
    chapterSourceId: "Source",
    chapterMangaId: "title",
    chapterNum,
    chapterVolume,
    creationDate: new Date(),
    errorCount: 0,
  };
}
