// SPDX-FileCopyrightText: 2026 TheyCallMePBJ
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { expect, test } from "vitest";

import {
  getSyncStatus,
  planProgressUpdate,
  processReadActions,
  type ListEntry,
} from "../../src/shared/progress";
import { readAction } from "./helpers";

const read = (chapterNum: number, chapterVolume?: number) => [{ chapterNum, chapterVolume }];
const entry = (chaptersRead: number, status: ListEntry["status"], volumesRead = 0) => ({
  chaptersRead,
  volumesRead,
  status,
});

test("adds a title that isn't on the list", () => {
  expect(planProgressUpdate({}, read(3))).toEqual({ chaptersRead: 3, status: "reading" });
});

test("never lowers the progress", () => {
  const title = { entry: entry(20, "reading") };
  expect(planProgressUpdate(title, read(5))).toBeUndefined();
  expect(planProgressUpdate(title, read(20.5))).toBeUndefined();
});

test("uses the highest chapter and volume, rounded down", () => {
  const actions = [...read(12.5, 3), ...read(10, 2), ...read(11)];
  expect(planProgressUpdate({ entry: entry(9, "reading", 1) }, actions)).toEqual({
    chaptersRead: 12,
    volumesRead: 3,
  });
  expect(planProgressUpdate({ entry: entry(9, "reading", 5) }, actions)).toEqual({
    chaptersRead: 12,
  });
});

test("changes the status only when needed", () => {
  const status = (current: ListEntry["status"]) =>
    planProgressUpdate({ entry: entry(1, current) }, read(2))?.status;
  expect(status("other")).toBe("reading");
  expect(status("reading")).toBeUndefined();
  expect(status("completed")).toBeUndefined();
  expect(status("rereading")).toBeUndefined();
});

test("completes a title at its last chapter", () => {
  const title = { entry: entry(99, "reading", 9), totalChapters: 100, totalVolumes: 10 };
  expect(planProgressUpdate(title, read(100))).toEqual({
    chaptersRead: 100,
    volumesRead: 10,
    status: "completed",
  });
  // Zero and null mean that the total is unknown
  expect(planProgressUpdate({ ...title, totalChapters: 0 }, read(100))?.status).toBeUndefined();
  expect(planProgressUpdate({ ...title, totalChapters: null }, read(100))?.status).toBeUndefined();
});

test("syncs once per title, and reports every action", async () => {
  const synced: Record<string, number> = {};
  const result = await processReadActions(
    [readAction("a", "1", 1), readAction("b", "2", 5), readAction("c", "1", 2)],
    async (mangaId, actions) => {
      synced[mangaId] = actions.length;
      if (mangaId === "2") throw new Error("Oops");
    },
  );

  expect(synced).toEqual({ "1": 2, "2": 1 });
  expect(result).toEqual({ successfulItems: ["a", "c"], failedItems: ["b"] });
  expect(getSyncStatus()).toMatch(/1 synced, 1 failed\n2: Error: Oops$/);
});
