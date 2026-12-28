// SPDX-FileCopyrightText: 2026 TheyCallMePBJ
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import type {
  ChapterReadActionQueueProcessingResult,
  TrackedMangaChapterReadAction,
} from "@paperback/types";
import { afterEach, expect, test, vi } from "vitest";

import { Anilist as extension } from "../../src/Anilist/main";
import { createToken, mockRequests, readAction } from "./helpers";

// The types don't include the methods that are added by the mixins of the extension
const Anilist = extension as unknown as {
  processChapterReadActionQueue(
    actions: TrackedMangaChapterReadAction[],
  ): Promise<ChapterReadActionQueueProcessingResult>;
};

afterEach(() => vi.restoreAllMocks());

type Body = { query: string; variables: Record<string, unknown> };

async function sync(media: unknown, chapterNum: number) {
  Application.setSecureState(createToken(1), "session");
  const requests = mockRequests(() => ({ body: { data: { Media: media } } }));
  const result = await Anilist.processChapterReadActionQueue([readAction("a", "2", chapterNum)]);
  return { result, bodies: requests.map(({ body }) => JSON.parse(body as string) as Body) };
}

test("leaves chapters queued when logged out", async () => {
  Application.setSecureState(null, "session");
  expect(await Anilist.processChapterReadActionQueue([readAction("a", "2", 4)])).toEqual({
    successfulItems: [],
    failedItems: [],
  });
});

test("starts and completes titles", async () => {
  const media = {
    chapters: 10,
    volumes: 2,
    mediaListEntry: { progress: 0, progressVolumes: 0, status: "PLANNING" },
  };
  expect((await sync(media, 4.5)).bodies[1]!.variables).toEqual({
    mediaId: 2,
    progress: 4,
    status: "CURRENT",
  });
  expect((await sync({ ...media, mediaListEntry: null }, 10)).bodies[1]!.variables).toEqual({
    mediaId: 2,
    progress: 10,
    progressVolumes: 2,
    status: "COMPLETED",
  });
});

test("doesn't lower the progress", async () => {
  const mediaListEntry = { progress: 8, progressVolumes: 1, status: "REPEATING" };
  const { result, bodies } = await sync({ chapters: null, volumes: null, mediaListEntry }, 5);
  expect(bodies).toHaveLength(1);
  expect(result.successfulItems).toEqual(["a"]);
});
