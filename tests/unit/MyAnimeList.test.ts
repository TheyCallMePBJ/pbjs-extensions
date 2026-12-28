// SPDX-FileCopyrightText: 2026 TheyCallMePBJ
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { ManagedCollectionChange, SourceManga } from "@paperback/types";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { TrackingForm } from "../../src/MyAnimeList/forms";
import { MyAnimeList } from "../../src/MyAnimeList/main";
import { getSession, makeRequest, saveLogin, setSession } from "../../src/MyAnimeList/network";
import { createToken, mockRequests, readAction } from "./helpers";

const TOKEN_URL = "https://myanimelist.net/v1/oauth2/token";
const request = { url: "https://api.myanimelist.net/v2/test", method: "GET" };
const freshToken = createToken(1);
const newToken = createToken(0);

beforeEach(() => setSession(undefined));
afterEach(() => vi.restoreAllMocks());

test("recognises the access token in either order", () => {
  for (const [first, second] of [
    [freshToken, "refresh"],
    ["refresh", freshToken],
  ] as const) {
    saveLogin(first, second);
    expect(getSession()).toMatchObject({ access_token: freshToken, refresh_token: "refresh" });
    expect(getSession()!.expires_in).toBeCloseTo(Date.now() / 1000 + 30 * 86_400, -2);
  }
});

test("uses the client ID when logged out, and the token when logged in", async () => {
  const requests = mockRequests(() => ({}));
  await makeRequest(request);
  saveLogin(freshToken, "refresh");
  await makeRequest(request);

  expect(requests).toHaveLength(2);
  expect(requests[0]!.headers).toHaveProperty("x-mal-client-id");
  expect(requests[0]!.headers).not.toHaveProperty("authorization");
  expect(requests[1]!.headers).toHaveProperty("authorization", `Bearer ${freshToken}`);
});

test("refreshes an old token once for simultaneous requests", async () => {
  saveLogin(createToken(20), "refresh");
  const requests = mockRequests(({ url }) => ({
    body: url === TOKEN_URL ? { access_token: newToken, refresh_token: "refresh2" } : {},
  }));
  await Promise.all([makeRequest(request), makeRequest(request), makeRequest(request)]);

  const refreshes = requests.filter(({ url }) => url === TOKEN_URL);
  expect(refreshes).toHaveLength(1);
  expect(refreshes[0]!.body).toMatch(
    /^client_id=\w+&grant_type=refresh_token&refresh_token=refresh$/,
  );
  expect(requests.slice(1).map(({ headers }) => headers!.authorization)).toEqual(
    Array(3).fill(`Bearer ${newToken}`),
  );
  expect(getSession()).toMatchObject({ access_token: newToken, refresh_token: "refresh2" });
});

test("keeps using a valid token when refreshing fails temporarily", async () => {
  const token = createToken(20);
  saveLogin(token, "refresh");
  mockRequests(({ url }) => (url === TOKEN_URL ? { status: 503 } : { body: "ok" }));

  expect(await makeRequest(request)).toBe("ok");
  expect(getSession()?.access_token).toBe(token);
});

test("logs out when the refresh token is rejected", async () => {
  saveLogin(createToken(40), "refresh");
  mockRequests(() => ({ status: 401 }));

  await expect(makeRequest(request)).rejects.toThrow("session expired");
  expect(getSession()).toBeUndefined();
});

test("refreshes and tries again when a token is revoked", async () => {
  saveLogin(freshToken, "refresh");
  mockRequests(({ url, headers }) => {
    if (url === TOKEN_URL) return { body: { access_token: newToken } };
    return headers!.authorization === `Bearer ${newToken}` ? { body: "ok" } : { status: 401 };
  });

  expect(await makeRequest(request)).toBe("ok");
  expect(getSession()).toMatchObject({ access_token: newToken, refresh_token: "refresh" });
});

test("syncs read chapters, and leaves them queued when logged out", async () => {
  const requests = mockRequests(({ method }) =>
    method === "GET"
      ? {
          body: {
            id: 2,
            title: "Title",
            num_chapters: 0,
            my_list_status: { status: "plan_to_read", num_chapters_read: 0, num_volumes_read: 0 },
          },
        }
      : {},
  );
  const actions = [readAction("a", "2", 4), readAction("b", "2", 5.5)];

  expect(await MyAnimeList.processChapterReadActionQueue(actions)).toEqual({
    successfulItems: [],
    failedItems: [],
  });
  expect(requests).toEqual([]);

  saveLogin(freshToken, "refresh");
  expect(await MyAnimeList.processChapterReadActionQueue(actions)).toEqual({
    successfulItems: ["a", "b"],
    failedItems: [],
  });
  expect(requests).toHaveLength(2);
  expect(requests[1]).toMatchObject({
    url: "https://api.myanimelist.net/v2/manga/2/my_list_status",
    method: "PUT",
    // Without an empty volume, which MyAnimeList rejects
    body: "status=reading&num_chapters_read=5",
  });
});

test("reports failed syncs instead of throwing", async () => {
  saveLogin(freshToken, "refresh");
  mockRequests(() => ({ status: 500 }));

  expect(await MyAnimeList.processChapterReadActionQueue([readAction("a", "2", 4)])).toEqual({
    successfulItems: [],
    failedItems: ["a"],
  });
});

test("edits a list entry with the form", async () => {
  saveLogin(freshToken, "refresh");
  const requests = mockRequests(() => ({
    body: {
      id: 2,
      title: "Title",
      num_chapters: 10,
      my_list_status: { status: "reading", score: 8, num_chapters_read: 3, comments: "A & B" },
    },
  }));
  const form = new TrackingForm("2");
  await form.load();
  expect(form.getSections().map(({ id }) => id)).toEqual(["progress", "notes", "delete"]);
  await form.formDidSubmit();

  expect(requests[1]!.body).toBe("status=reading&score=8&num_chapters_read=3&comments=A%20%26%20B");
});

test("splits the list into collections over multiple pages", async () => {
  saveLogin(freshToken, "refresh");
  const entry = (id: number, status: string) => ({
    node: { id, title: `Title ${id}` },
    list_status: { status },
  });
  mockRequests(({ url }) => ({
    body: url.endsWith("next")
      ? { data: [entry(3, "reading")] }
      : {
          data: [entry(1, "reading"), entry(2, "completed")],
          paging: { next: "https://api.myanimelist.net/v2/next" },
        },
  }));

  const collections = await MyAnimeList.getManagedCollections();
  const items = await MyAnimeList.getManagedCollectionItems(collections);
  expect(
    Object.fromEntries(items.map((item) => [item.collectionId, item.items.map((i) => i.mangaId)])),
  ).toEqual({ reading: ["1", "3"], plan_to_read: [], completed: ["2"], on_hold: [], dropped: [] });
});

test("moves titles between collections, but never deletes them", async () => {
  saveLogin(freshToken, "refresh");
  const requests = mockRequests(() => ({}));
  const sourceManga = { mangaId: "2" } as SourceManga;
  const to = { id: "completed", title: "Completed" };
  const from = { id: "reading", title: "Reading" };
  const changes: ManagedCollectionChange[] = [
    { id: "x", type: "move", from, to, sourceManga },
    { id: "y", type: "remove", from, sourceManga },
  ];

  const failures = await MyAnimeList.applyManagedCollectionChanges(changes);
  expect(failures.map(({ changeId }) => changeId)).toEqual(["y"]);
  expect(requests.map(({ method, body }) => [method, body])).toEqual([["PUT", "status=completed"]]);
});
