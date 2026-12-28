// SPDX-FileCopyrightText: 2023 Netsky
// SPDX-FileCopyrightText: 2026 TheyCallMePBJ
//
// SPDX-License-Identifier: GPL-3.0-or-later

import {
  DiscoverSectionType,
  type ChapterReadActionQueueProcessingResult,
  type DiscoverSection,
  type DiscoverSectionItem,
  type ExtensionImpl,
  type Form,
  type ManagedCollection,
  type ManagedCollectionChange,
  type ManagedCollectionChangeFailure,
  type ManagedCollectionItems,
  type MangaProgress,
  type Metadata,
  type PagedResults,
  type SearchQuery,
  type SearchResultItem,
  type SortingOption,
  type SourceManga,
  type TrackedMangaChapterReadAction,
} from "@paperback/types";

import { planProgressUpdate, processReadActions } from "../shared/progress";
import { SettingsForm, TrackingForm, updateListStatus } from "./forms";
import {
  API,
  DETAIL_FIELDS,
  LIST_FIELDS,
  LIST_STATUSES,
  PAGE_SIZE,
  RANKINGS,
  TRACKING_FIELDS,
  type ListStatusId,
  type MangaPage,
  type PageMetadata,
} from "./models";
import { getSession, makeRequest, rateLimiter, requireLogin } from "./network";
import { parseManga, parseMangaInfo, parseMangaList, parseTrackedTitle } from "./parsers";
import type pbconfig from "./pbconfig";

async function getMangaList(path: string, metadata: PageMetadata | undefined) {
  const offset = metadata?.offset ?? 0;
  const body = await makeRequest({
    url: `${API}/${path}&fields=${LIST_FIELDS}&limit=${PAGE_SIZE}&offset=${offset}&nsfw=true`,
    method: "GET",
  });

  return parseMangaList(body, offset);
}

async function syncTitle(mangaId: string, actions: TrackedMangaChapterReadAction[]) {
  const manga = parseManga(
    await makeRequest({ url: `${API}/manga/${mangaId}?fields=${TRACKING_FIELDS}`, method: "GET" }),
  );
  const update = planProgressUpdate(parseTrackedTitle(manga), actions);
  if (!update) return;

  await updateListStatus(mangaId, {
    status: update.status,
    num_chapters_read: update.chaptersRead,
    num_volumes_read: update.volumesRead,
  });
}

export class MyAnimeListExtension implements ExtensionImpl<typeof pbconfig> {
  async initialise(): Promise<void> {
    rateLimiter.registerInterceptor();
  }

  async getSettingsForm(): Promise<Form> {
    return new SettingsForm();
  }

  async getDiscoverSections(): Promise<DiscoverSection[]> {
    // The IDs are the ranking types of the API
    return [
      { id: "bypopularity", title: "Most Popular", type: DiscoverSectionType.prominentCarousel },
      { id: "all", title: "Top Rated", type: DiscoverSectionType.simpleCarousel },
      { id: "manhwa", title: "Top Manhwa", type: DiscoverSectionType.simpleCarousel },
      { id: "manhua", title: "Top Manhua", type: DiscoverSectionType.simpleCarousel },
    ];
  }

  async getDiscoverSectionItems(
    section: DiscoverSection,
    metadata: PageMetadata | undefined,
  ): Promise<PagedResults<DiscoverSectionItem>> {
    const list = await getMangaList(`manga/ranking?ranking_type=${section.id}`, metadata);
    const type =
      section.type === DiscoverSectionType.prominentCarousel
        ? "prominentCarouselItem"
        : "simpleCarouselItem";

    return { ...list, items: list.items.map((item) => ({ ...item, metadata: undefined, type })) };
  }

  async getSortingOptions(query: SearchQuery<Metadata>): Promise<SortingOption[]> {
    // Results for a title are always sorted by relevance
    return query.title.trim() ? [] : RANKINGS;
  }

  async getSearchResults(
    query: SearchQuery<Metadata>,
    metadata: PageMetadata | undefined,
    sortingOption: SortingOption | undefined,
  ): Promise<PagedResults<SearchResultItem>> {
    const title = query.title.trim();
    if (!title) {
      const ranking = sortingOption?.id ?? RANKINGS[0]!.id;
      return getMangaList(`manga/ranking?ranking_type=${ranking}`, metadata);
    }

    // The API returns an error for titles with fewer than 3 or more than 64 characters
    if (title.length < 3) return { items: [] };
    return getMangaList(`manga?q=${encodeURIComponent(title.slice(0, 64))}`, metadata);
  }

  async getMangaDetails(mangaId: string): Promise<SourceManga> {
    const body = await makeRequest({
      url: `${API}/manga/${mangaId}?fields=${DETAIL_FIELDS}`,
      method: "GET",
    });

    return { mangaId, mangaInfo: parseMangaInfo(parseManga(body)) };
  }

  async getMangaProgressManagementForm(sourceManga: SourceManga): Promise<Form> {
    requireLogin();
    return new TrackingForm(sourceManga.mangaId);
  }

  async getMangaProgress(sourceManga: SourceManga): Promise<MangaProgress | undefined> {
    requireLogin();
    const { my_list_status: entry } = parseManga(
      await makeRequest({
        url: `${API}/manga/${sourceManga.mangaId}?fields=${TRACKING_FIELDS}`,
        method: "GET",
      }),
    );
    if (!entry) return undefined;

    const chapNum = entry.num_chapters_read ?? 0;
    return {
      sourceManga,
      lastReadChapter: {
        chapterId: String(chapNum),
        sourceManga,
        langCode: "unknown",
        chapNum,
        volume: entry.num_volumes_read || undefined,
      },
      lastReadTime: entry.updated_at ? new Date(entry.updated_at) : undefined,
      userRating: entry.score || undefined,
    };
  }

  async processChapterReadActionQueue(
    actions: TrackedMangaChapterReadAction[],
  ): Promise<ChapterReadActionQueueProcessingResult> {
    // The app keeps actions that are in neither list, to sync them after logging in
    if (!getSession()) return { successfulItems: [], failedItems: [] };

    return processReadActions(actions, syncTitle);
  }

  async getManagedCollections(): Promise<ManagedCollection[]> {
    requireLogin();
    return LIST_STATUSES.map(({ id, title }) => ({ id, title, exclusiveGroup: "status" }));
  }

  async getManagedCollectionItems(
    collections: ManagedCollection[],
  ): Promise<ManagedCollectionItems[]> {
    requireLogin();

    const itemsByStatus = new Map<string | undefined, SourceManga[]>();
    let url: string | undefined =
      `${API}/users/@me/mangalist?fields=list_status,${DETAIL_FIELDS}&limit=500&nsfw=true`;
    while (url) {
      const page = JSON.parse(await makeRequest({ url, method: "GET" })) as MangaPage;
      for (const { node, list_status } of page.data ?? []) {
        const items = itemsByStatus.get(list_status?.status) ?? [];
        items.push({ mangaId: String(node.id), mangaInfo: parseMangaInfo(node) });
        itemsByStatus.set(list_status?.status, items);
      }
      url = page.paging?.next;
    }

    return collections.map(({ id }) => ({ collectionId: id, items: itemsByStatus.get(id) ?? [] }));
  }

  async applyManagedCollectionChanges(
    changes: ManagedCollectionChange[],
  ): Promise<ManagedCollectionChangeFailure[]> {
    requireLogin();

    const failures: ManagedCollectionChangeFailure[] = [];
    for (const change of changes) {
      try {
        if (change.type === "remove") {
          // MyAnimeList would delete the progress, score, and notes too
          throw new Error("Remove titles from your list through their tracking form instead");
        }
        await updateListStatus(change.sourceManga.mangaId, {
          status: change.to.id as ListStatusId,
        });
      } catch (error) {
        failures.push({
          changeId: change.id,
          reason: error instanceof Error ? error.message : String(error),
        });
      }
    }
    return failures;
  }
}

export const MyAnimeList = new MyAnimeListExtension();
