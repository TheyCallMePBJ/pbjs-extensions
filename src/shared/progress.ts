// SPDX-FileCopyrightText: 2023 Netsky
// SPDX-FileCopyrightText: 2026 TheyCallMePBJ
//
// SPDX-License-Identifier: GPL-3.0-or-later

import type {
  ChapterReadActionQueueProcessingResult,
  TrackedMangaChapterReadAction,
} from "@paperback/types";

/** A list entry of a tracker, with only what matters for syncing the reading progress. */
export type ListEntry = {
  chaptersRead: number;
  volumesRead: number;
  // "other" is every status that changes to reading when a chapter is read, such as planned
  status: "reading" | "completed" | "rereading" | "other";
};

export type TrackedTitle = {
  entry?: ListEntry;
  // Undefined or zero when the total isn't known, such as for titles that are still releasing
  totalChapters?: number | null;
  totalVolumes?: number | null;
};

export type ProgressUpdate = {
  chaptersRead: number;
  volumesRead?: number;
  // Undefined when the status should stay the same
  status?: "reading" | "completed";
};

/** Returns what to change after reading chapters, or undefined when nothing has to change. */
export function planProgressUpdate(
  title: TrackedTitle,
  actions: Pick<TrackedMangaChapterReadAction, "chapterNum" | "chapterVolume">[],
): ProgressUpdate | undefined {
  // The trackers only support whole numbers
  const chapter = Math.max(...actions.map((action) => Math.floor(action.chapterNum)));
  const volume = Math.max(0, ...actions.map((action) => Math.floor(action.chapterVolume ?? 0)));
  const { entry, totalChapters, totalVolumes } = title;

  // Never lower the progress, such as when an earlier chapter is read again
  if (entry && entry.chaptersRead >= chapter) return undefined;

  if (totalChapters && chapter >= totalChapters) {
    return {
      chaptersRead: totalChapters,
      volumesRead: totalVolumes || undefined,
      status: "completed",
    };
  }

  return {
    chaptersRead: chapter,
    volumesRead: volume > (entry?.volumesRead ?? 0) ? volume : undefined,
    status: !entry || entry.status === "other" ? "reading" : undefined,
  };
}

/**
 * Syncs the read chapters with one update per title. When a title fails, all of its actions are
 * marked as failed so that the app tries them again later. Never throws.
 */
export async function processReadActions(
  actions: TrackedMangaChapterReadAction[],
  syncTitle: (mangaId: string, actions: TrackedMangaChapterReadAction[]) => Promise<void>,
): Promise<ChapterReadActionQueueProcessingResult> {
  const actionsByTitle = new Map<string, TrackedMangaChapterReadAction[]>();
  for (const action of actions) {
    const { mangaId } = action.sourceManga;
    actionsByTitle.set(mangaId, [...(actionsByTitle.get(mangaId) ?? []), action]);
  }

  const result: ChapterReadActionQueueProcessingResult = { successfulItems: [], failedItems: [] };
  const errors: string[] = [];
  for (const [mangaId, titleActions] of actionsByTitle) {
    const ids = titleActions.map((action) => action.id);
    try {
      await syncTitle(mangaId, titleActions);
      result.successfulItems.push(...ids);
    } catch (error) {
      result.failedItems.push(...ids);
      errors.push(`${mangaId}: ${String(error)}`);
    }
  }

  if (actionsByTitle.size > 0) {
    const synced = actionsByTitle.size - errors.length;
    saveSyncStatus([`${synced} synced, ${errors.length} failed`, ...errors.slice(0, 1)]);
  }
  return result;
}

function saveSyncStatus(lines: string[]): void {
  const date = new Date().toISOString().slice(0, 16).replace("T", " ");
  Application.setState(`${date} UTC: ${lines.join("\n").slice(0, 300)}`, "lastSyncStatus");
}

/** What the last sync did, to show in the settings. */
export function getSyncStatus(): string {
  return (Application.getState("lastSyncStatus") as string | undefined) ?? "Never";
}
