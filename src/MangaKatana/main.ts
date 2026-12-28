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
  type SourceManga,
} from "@paperback/types";

import { Site, type PageMetadata } from "../shared/site";
import { SearchForm } from "./forms";
import { DOMAIN, LIST_PATHS, type SearchMetadata } from "./models";
import {
  parseChapterPages,
  parseChapters,
  parseGenres,
  parseHomepageList,
  parseMangaDetails,
  parseTitleList,
} from "./parsers";
import type pbconfig from "./pbconfig";

const site = new Site(DOMAIN, 3);

// The website answers with an empty page when searches follow each other too quickly
async function search(url: string): Promise<string> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const body = await site.get(url);
    if (body.trim() !== "") return body;
    await Application.sleep(2);
  }

  throw new Error("MangaKatana is limiting searches, try again in a few seconds");
}

export class MangaKatanaExtension implements ExtensionImpl<typeof pbconfig> {
  async initialise(): Promise<void> {
    site.registerInterceptors();
  }

  async cloudflareBypassCompleted(_request: Request, cookies: Cookie[]): Promise<void> {
    site.saveCloudflareCookies(cookies);
  }

  async getDiscoverSections(): Promise<DiscoverSection[]> {
    return [
      { id: "hot_update", title: "Hot Updates", type: DiscoverSectionType.prominentCarousel },
      { id: "latest", title: "Latest Updates", type: DiscoverSectionType.chapterUpdates },
      { id: "hot_book", title: "Hot Manga", type: DiscoverSectionType.simpleCarousel },
      { id: "new", title: "New Manga", type: DiscoverSectionType.simpleCarousel },
      { id: "genres", title: "Genres", type: DiscoverSectionType.genres },
    ];
  }

  async getDiscoverSectionItems(
    section: DiscoverSection,
    metadata: PageMetadata | undefined,
  ): Promise<PagedResults<DiscoverSectionItem>> {
    if (section.id === "genres") {
      const genres = parseGenres(await site.get(`${DOMAIN}/genres`));
      return {
        items: genres.map(({ id, title }) => ({
          type: "genresCarouselItem",
          name: title,
          searchQuery: { title: "", metadata: { genres: { [id]: "included" } } },
        })),
      };
    }

    const path = LIST_PATHS[section.id];
    if (!path) {
      const items = parseHomepageList(await site.get(`${DOMAIN}/`), section.id);
      return {
        items: items.map(({ chapter, ...item }) => ({
          ...item,
          type:
            section.type === DiscoverSectionType.prominentCarousel
              ? "prominentCarouselItem"
              : "simpleCarouselItem",
          subtitle: chapter?.name,
        })),
      };
    }

    const page = metadata?.page ?? 1;
    const { items, hasNextPage } = parseTitleList(await site.get(`${DOMAIN}/${path}/page/${page}`));

    return {
      items: items.map(({ chapter, ...item }) =>
        section.type === DiscoverSectionType.chapterUpdates && chapter
          ? {
              ...item,
              type: "chapterUpdatesCarouselItem",
              chapterId: chapter.chapterId,
              subtitle: chapter.name,
            }
          : { ...item, type: "simpleCarouselItem", subtitle: chapter?.name },
      ),
      metadata: hasNextPage ? { page: page + 1 } : undefined,
    };
  }

  async getAdvancedSearchForm(query: SearchQuery<SearchMetadata>): Promise<AdvancedSearchForm> {
    return new SearchForm(parseGenres(await site.get(`${DOMAIN}/genres`)), query.metadata);
  }

  async getSearchResults(
    query: SearchQuery<SearchMetadata>,
    metadata: PageMetadata | undefined,
  ): Promise<PagedResults<SearchResultItem>> {
    const page = metadata?.page ?? 1;
    const title = query.title.trim();
    const genres = Object.entries(query.metadata?.genres ?? {});
    const genresWithState = (state: string) =>
      genres
        .filter((genre) => genre[1] === state)
        .map(([id]) => id)
        .join("_");

    const body = await search(
      title
        ? // The path with a page number is a 404 when there are no results
          `${DOMAIN}/${page > 1 ? `page/${page}` : ""}?search=${encodeURIComponent(title)}&search_by=m_name`
        : `${DOMAIN}/genres/page/${page}?filter=1` +
            `&include=${genresWithState("included")}&exclude=${genresWithState("excluded")}` +
            "&include_mode=and&bookmark_opts=off&chapters=1",
    );
    const { items, hasNextPage } = parseTitleList(body);

    return {
      items: items.map(({ chapter, ...item }) => ({ ...item, subtitle: chapter?.name })),
      metadata: hasNextPage ? { page: page + 1 } : undefined,
    };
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
    const mangaId = chapter.sourceManga.mangaId;
    const body = await site.get(`${DOMAIN}/manga/${mangaId}/${chapter.chapterId}`);

    return { id: chapter.chapterId, mangaId, pages: parseChapterPages(body) };
  }
}

export const MangaKatana = new MangaKatanaExtension();
