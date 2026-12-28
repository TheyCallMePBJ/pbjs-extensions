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
import { API, DOMAIN, PAGE_SIZE, SORTING_OPTIONS, type SearchMetadata } from "./models";
import {
  parseChapterPages,
  parseChapters,
  parseGenres,
  parseMangaDetails,
  parseSeriesList,
  parseTrendingList,
} from "./parsers";
import type pbconfig from "./pbconfig";

const site = new Site(DOMAIN, 4);

async function getSeries(page: number, parameters: Record<string, string | undefined>) {
  const query = Object.entries({
    limit: String(PAGE_SIZE),
    offset: String((page - 1) * PAGE_SIZE),
    ...parameters,
  })
    .flatMap(([key, value]) => (value ? [`${key}=${encodeURIComponent(value)}`] : []))
    .join("&");
  const { items, hasNextPage } = parseSeriesList(await site.get(`${API}/series?${query}`));

  return { items, metadata: hasNextPage ? { page: page + 1 } : undefined };
}

export class AsuraScansExtension implements ExtensionImpl<typeof pbconfig> {
  async initialise(): Promise<void> {
    site.registerInterceptors();
  }

  async cloudflareBypassCompleted(_request: Request, cookies: Cookie[]): Promise<void> {
    site.saveCloudflareCookies(cookies);
  }

  async getDiscoverSections(): Promise<DiscoverSection[]> {
    return [
      { id: "trending", title: "Popular This Week", type: DiscoverSectionType.prominentCarousel },
      { id: "latest", title: "Latest Updates", type: DiscoverSectionType.chapterUpdates },
      { id: "popular", title: "Most Popular", type: DiscoverSectionType.simpleCarousel },
      { id: "newest", title: "New Series", type: DiscoverSectionType.simpleCarousel },
      { id: "genres", title: "Genres", type: DiscoverSectionType.genres },
    ];
  }

  async getDiscoverSectionItems(
    section: DiscoverSection,
    metadata: PageMetadata | undefined,
  ): Promise<PagedResults<DiscoverSectionItem>> {
    if (section.id === "trending") {
      const items = parseTrendingList(await site.get(`${API}/trending/week?limit=${PAGE_SIZE}`));
      return { items: items.map((item) => ({ ...item, type: "prominentCarouselItem" })) };
    }
    if (section.id === "genres") {
      const genres = parseGenres(await site.get(`${API}/genres`));
      return {
        items: genres.map(({ id, title }) => ({
          type: "genresCarouselItem",
          name: title,
          searchQuery: { title: "", metadata: { genres: [id] } },
        })),
      };
    }

    // The IDs of the other sections are the sorting options of the API
    const series = await getSeries(metadata?.page ?? 1, { sort: section.id });
    return {
      ...series,
      items: series.items.map(({ chapter, ...item }) =>
        section.type === DiscoverSectionType.chapterUpdates && chapter
          ? { ...item, ...chapter, type: "chapterUpdatesCarouselItem" }
          : { ...item, type: "simpleCarouselItem" },
      ),
    };
  }

  async getSortingOptions(): Promise<SortingOption[]> {
    return SORTING_OPTIONS;
  }

  async getAdvancedSearchForm(query: SearchQuery<SearchMetadata>): Promise<AdvancedSearchForm> {
    return new SearchForm(parseGenres(await site.get(`${API}/genres`)), query.metadata);
  }

  async getSearchResults(
    query: SearchQuery<SearchMetadata>,
    metadata: PageMetadata | undefined,
    sortingOption: SortingOption | undefined,
  ): Promise<PagedResults<SearchResultItem>> {
    const series = await getSeries(metadata?.page ?? 1, {
      search: query.title.trim(),
      genres: query.metadata?.genres?.join(","),
      status: query.metadata?.status,
      type: query.metadata?.type,
      sort: sortingOption?.id,
    });

    return {
      ...series,
      items: series.items.map(({ mangaId, title, imageUrl, subtitle }) => ({
        mangaId,
        title,
        imageUrl,
        subtitle,
      })),
    };
  }

  async getMangaDetails(mangaId: string): Promise<SourceManga> {
    return { mangaId, mangaInfo: parseMangaDetails(await site.get(`${API}/series/${mangaId}`)) };
  }

  async getChapters(sourceManga: SourceManga): Promise<Chapter[]> {
    const body = await site.get(`${API}/series/${sourceManga.mangaId}/chapters`);
    return parseChapters(body).map((chapter) => ({ ...chapter, sourceManga }));
  }

  async getChapterDetails(chapter: Chapter): Promise<ChapterDetails> {
    const mangaId = chapter.sourceManga.mangaId;
    const body = await site.get(`${API}/series/${mangaId}/chapters/${chapter.chapterId}`);

    return { id: chapter.chapterId, mangaId, pages: parseChapterPages(body) };
  }
}

export const AsuraScans = new AsuraScansExtension();
