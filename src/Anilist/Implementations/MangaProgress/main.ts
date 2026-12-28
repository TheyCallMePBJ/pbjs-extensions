// SPDX-FileCopyrightText: 2026 The Inkdex maintainers
// SPDX-FileCopyrightText: 2026 TheyCallMePBJ
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
  type Chapter,
  type ChapterReadActionQueueProcessingResult,
  type Form,
  type MangaProgress,
  type MangaProgressProviding,
  type SourceManga,
  type TrackedMangaChapterReadAction,
} from "@paperback/types";

import { type ListEntry, planProgressUpdate, processReadActions } from "../../../shared/progress";
import {
  MediaListStatus,
  type SyncState,
  syncStateQuery,
  type SyncStateVariables,
  type TitleProgress,
  titleProgressMutationMutation,
  type TitleProgressMutationVariables,
  titleProgressQuery,
  type TitleProgressQueryVeriables,
} from "../../GraphQL/Tracking";
import makeRequest from "../../Services/Requests";
import { TrackingForm } from "./form";

export class MangaProgressImplementation implements MangaProgressProviding {
  async getMangaProgressManagementForm(sourceManga: SourceManga): Promise<Form> {
    // The ID is null after logging out, which is not the same as NaN when converted to a number
    const viewerId = Number(Application.getState("viewer-id") ?? NaN);

    if (isNaN(viewerId)) {
      throw new Error("You are not authenticated, please log in through the AniList settings");
    }

    return new TrackingForm(viewerId, Number(sourceManga.mangaId));
  }

  async getMangaProgress(sourceManga: SourceManga): Promise<MangaProgress | undefined> {
    // The ID is null after logging out, which is not the same as NaN when converted to a number
    const viewerId = Number(Application.getState("viewer-id") ?? NaN);

    if (isNaN(viewerId)) {
      throw new Error("You are not authenticated, please log in through the AniList settings");
    }

    const queryVariables: TitleProgressQueryVeriables = {
      userId: viewerId,
      mediaId: Number(sourceManga.mangaId),
    };

    let mediaList;
    try {
      const json = await makeRequest<TitleProgress, TitleProgressQueryVeriables>(
        titleProgressQuery,
        true,
        queryVariables,
      );
      mediaList = json.MediaList;
    } catch (error) {
      if (!error?.toString().includes("[404]")) {
        throw error;
      }

      return;
    }

    const lastReadChapter: Chapter = {
      chapterId: String(mediaList.progress),
      sourceManga,
      langCode: "unknown",
      chapNum: mediaList.progress,
      volume: mediaList.progressVolumes,
    };

    const lastReadTime = new Date(0);
    lastReadTime.setUTCSeconds(mediaList.updatedAt);

    const mangaProgress: MangaProgress = {
      sourceManga,
      lastReadChapter,
      lastReadTime,
      userRating: mediaList.score,
    };

    return mangaProgress;
  }

  async processChapterReadActionQueue(
    actions: TrackedMangaChapterReadAction[],
  ): Promise<ChapterReadActionQueueProcessingResult> {
    // The app keeps actions that are in neither list, to sync them after logging in
    if (Application.getSecureState("session") == undefined) {
      return { successfulItems: [], failedItems: [] };
    }

    return processReadActions(actions, syncTitle);
  }
}

async function syncTitle(mangaId: string, actions: TrackedMangaChapterReadAction[]): Promise<void> {
  const mediaId = Number(mangaId);
  const { Media: media } = await makeRequest<SyncState, SyncStateVariables>(syncStateQuery, true, {
    mediaId,
  });
  const entry = media.mediaListEntry;

  const update = planProgressUpdate(
    {
      totalChapters: media.chapters,
      totalVolumes: media.volumes,
      entry: entry
        ? {
            chaptersRead: entry.progress ?? 0,
            volumesRead: entry.progressVolumes ?? 0,
            status: parseEntryStatus(entry.status),
          }
        : undefined,
    },
    actions,
  );
  if (!update) return;

  await makeRequest<unknown, TitleProgressMutationVariables>(titleProgressMutationMutation, true, {
    mediaId,
    progress: update.chaptersRead,
    progressVolumes: update.volumesRead,
    status:
      update.status &&
      (update.status === "completed" ? MediaListStatus.COMPLETED.id : MediaListStatus.CURRENT.id),
  });
}

function parseEntryStatus(status: string | null): ListEntry["status"] {
  switch (status) {
    case MediaListStatus.CURRENT.id:
      return "reading";
    case MediaListStatus.COMPLETED.id:
      return "completed";
    case MediaListStatus.REPEATING.id:
      return "rereading";
    default:
      return "other";
  }
}
