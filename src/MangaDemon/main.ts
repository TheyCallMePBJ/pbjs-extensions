// SPDX-FileCopyrightText: 2026 The Inkdex maintainers
// SPDX-FileCopyrightText: 2026 TheyCallMePBJ
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
  DiscoverSectionType,
  type AdvancedSearchForm,
  type Chapter,
  type ChapterDetails,
  type Cookie,
  type DiscoverSection,
  type DiscoverSectionItem,
  type ExtensionImpl,
  type PagedResults,
  type Request,
  type SearchQuery,
  type SearchResultItem,
  type SortingOption,
  type SourceManga,
} from "@paperback/types";

import { Site, type PageMetadata } from "../shared/site";
import { SearchForm } from "./forms";
import { DOMAIN, LIST_PATHS, SORTING_OPTIONS, type SearchMetadata } from "./models";
import {
  parseAdvancedSearch,
  parseChapterPages,
  parseChapters,
  parseGenres,
  parseMangaDetails,
  parseMostViewed,
  parseTitleSearch,
  parseUpdateList,
} from "./parsers";
import type pbconfig from "./pbconfig";

const site = new Site(DOMAIN, 4);

export class MangaDemonExtension implements ExtensionImpl<typeof pbconfig> {
  async initialise(): Promise<void> {
    site.registerInterceptors();
  }

  async cloudflareBypassCompleted(_request: Request, cookies: Cookie[]): Promise<void> {
    site.saveCloudflareCookies(cookies);
  }

  async getDiscoverSections(): Promise<DiscoverSection[]> {
    return [
      { id: "popular", title: "Most Viewed Today", type: DiscoverSectionType.prominentCarousel },
      { id: "latest", title: "Latest Updates", type: DiscoverSectionType.chapterUpdates },
      { id: "translations", title: "Our Translations", type: DiscoverSectionType.simpleCarousel },
      { id: "new", title: "New Titles", type: DiscoverSectionType.simpleCarousel },
    ];
  }

  async getDiscoverSectionItems(
    section: DiscoverSection,
    metadata: PageMetadata | undefined,
  ): Promise<PagedResults<DiscoverSectionItem>> {
    if (section.id === "popular") {
      const items = parseMostViewed(await site.get(`${DOMAIN}/`));
      return { items: items.map((item) => ({ ...item, type: "prominentCarouselItem" })) };
    }

    const page = metadata?.page ?? 1;
    const body = await site.get(`${DOMAIN}/${LIST_PATHS[section.id]}?list=${page}`);
    const { items, hasNextPage } = parseUpdateList(body);

    return {
      items: items.map(({ chapter, ...item }) =>
        section.type === DiscoverSectionType.chapterUpdates && chapter
          ? {
              ...item,
              type: "chapterUpdatesCarouselItem",
              chapterId: chapter.chapterId,
              subtitle: chapter.name,
              publishDate: chapter.publishDate,
            }
          : { ...item, type: "simpleCarouselItem", subtitle: chapter?.name },
      ),
      metadata: hasNextPage ? { page: page + 1 } : undefined,
    };
  }

  async getSortingOptions(): Promise<SortingOption[]> {
    return SORTING_OPTIONS;
  }

  async getAdvancedSearchForm(query: SearchQuery<SearchMetadata>): Promise<AdvancedSearchForm> {
    const genres = parseGenres(await site.get(`${DOMAIN}/advanced.php`));
    return new SearchForm(genres, query.metadata);
  }

  async getSearchResults(
    query: SearchQuery<SearchMetadata>,
    metadata: PageMetadata | undefined,
    sortingOption: SortingOption | undefined,
  ): Promise<PagedResults<SearchResultItem>> {
    // The website can't combine a title with filters, and only has one page of title results
    const title = query.title.trim();
    if (title) {
      const body = await site.get(`${DOMAIN}/search.php?manga=${encodeURIComponent(title)}`);
      return { items: parseTitleSearch(body) };
    }

    const page = metadata?.page ?? 1;
    const parameters = [
      `list=${page}`,
      ...(query.metadata?.genres ?? []).map((genre) => `genre[]=${genre}`),
      `status=${query.metadata?.status ?? "all"}`,
      `orderby=${(sortingOption?.id ?? SORTING_OPTIONS[0]!.id).replace("_", "%20")}`,
    ];
    const body = await site.get(`${DOMAIN}/advanced.php?${parameters.join("&")}`);
    const { items, hasNextPage } = parseAdvancedSearch(body);

    return { items, metadata: hasNextPage ? { page: page + 1 } : undefined };
  }

  async getMangaDetails(mangaId: string): Promise<SourceManga> {
    const shareUrl = `${DOMAIN}/manga/${mangaId}`;
    return { mangaId, mangaInfo: { ...parseMangaDetails(await site.get(shareUrl)), shareUrl } };
  }

  async getChapters(sourceManga: SourceManga): Promise<Chapter[]> {
    const body = await site.get(`${DOMAIN}/manga/${sourceManga.mangaId}`);
    return parseChapters(body).map((chapter) => ({ ...chapter, sourceManga }));
  }

  async getChapterDetails(chapter: Chapter): Promise<ChapterDetails> {
    const body = await site.get(`${DOMAIN}/chaptered.php?${chapter.chapterId}`);

    return {
      id: chapter.chapterId,
      mangaId: chapter.sourceManga.mangaId,
      pages: parseChapterPages(body),
    };
  }
}

export const MangaDemon = new MangaDemonExtension();
