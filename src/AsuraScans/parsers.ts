// SPDX-FileCopyrightText: 2026 TheyCallMePBJ
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { ContentRating, type MangaInfo, type Tag } from "@paperback/types";
import * as cheerio from "cheerio";

import {
  DOMAIN,
  type ApiChapter,
  type ApiChapterDetails,
  type ApiGenre,
  type ApiList,
  type ApiSeries,
  type ApiTrendingSeries,
  type ParsedChapter,
} from "./models";

export type ParsedTitle = {
  mangaId: string;
  title: string;
  imageUrl: string;
  subtitle?: string;
  chapter?: { chapterId: string; publishDate?: Date };
};

// The API sometimes wraps the same response in an additional "data" object
function parseResponse<T>(body: string): T {
  const response = JSON.parse(body) as { data?: unknown };
  const isWrapped =
    typeof response.data === "object" && response.data !== null && !Array.isArray(response.data);

  return (isWrapped ? response.data : response) as T;
}

function isFree(chapter: ApiChapter): boolean {
  return !chapter.is_premium && !chapter.is_locked;
}

function parseDate(date: string | undefined): Date | undefined {
  return date ? new Date(date) : undefined;
}

function parseText(html: string | null | undefined): string {
  return cheerio
    .load((html ?? "").replace(/<br\s*\/?>|<\/p>/g, "\n"))
    .text()
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function parseSeriesList(body: string): { items: ParsedTitle[]; hasNextPage: boolean } {
  const { data, meta } = parseResponse<ApiList<ApiSeries>>(body);

  return {
    items: (data ?? []).map((series) => {
      // Early access chapters can't be opened, so show the latest one that can
      const chapter = series.latest_chapters?.find(isFree);
      return {
        mangaId: series.slug,
        title: parseText(series.title),
        imageUrl: series.cover ?? "",
        subtitle: chapter ? `Chapter ${chapter.number}` : undefined,
        chapter: chapter
          ? { chapterId: String(chapter.number), publishDate: parseDate(chapter.published_at) }
          : undefined,
      };
    }),
    hasNextPage: meta?.has_more === true,
  };
}

export function parseTrendingList(body: string): ParsedTitle[] {
  const { data } = parseResponse<ApiList<ApiTrendingSeries>>(body);

  return (data ?? []).map((series) => ({
    mangaId: series.slug,
    title: parseText(series.title),
    imageUrl: series.cover_url ?? "",
    subtitle: series.latest_chapter_number ? `Chapter ${series.latest_chapter_number}` : undefined,
  }));
}

export function parseGenres(body: string): Tag[] {
  const { data } = parseResponse<ApiList<ApiGenre>>(body);
  if (!data?.length) throw new Error("No genres found in the response");

  return data.map(({ slug, name }) => ({ id: slug, title: name }));
}

export function parseMangaDetails(body: string): MangaInfo {
  const { series } = parseResponse<{ series?: ApiSeries }>(body);
  if (!series?.title) throw new Error("No title found in the response");

  return {
    primaryTitle: parseText(series.title),
    secondaryTitles: series.alt_titles ?? [],
    thumbnailUrl: series.cover ?? "",
    bannerUrl: series.banner || undefined,
    synopsis: parseText(series.description),
    contentRating: ContentRating.EVERYONE,
    isWebtoon: series.type !== "manga",
    author: series.author || undefined,
    artist: series.artist || undefined,
    status: series.status ? series.status[0]!.toUpperCase() + series.status.slice(1) : undefined,
    rating: series.rating ? series.rating / 10 : undefined,
    shareUrl: `${DOMAIN}${series.public_url ?? `/comics/${series.slug}`}`,
    tagGroups: [
      {
        id: "genres",
        title: "Genres",
        tags: (series.genres ?? []).map(({ slug, name }) => ({ id: slug, title: name })),
      },
    ],
  };
}

export function parseChapters(body: string): ParsedChapter[] {
  const { data } = parseResponse<ApiList<ApiChapter>>(body);
  // An empty list would remove the chapters, and with them the reading progress
  if (!data?.length) throw new Error("No chapters found in the response");

  const chapters = data.filter(isFree).sort((a, b) => b.number - a.number);
  if (chapters.length === 0) throw new Error("All chapters of this title are still early access");

  return chapters.map((chapter, index) => ({
    // The number instead of the ID, just like the 0.8 extension, to keep the reading progress
    chapterId: String(chapter.number),
    chapNum: chapter.number,
    title: chapter.title?.trim() || undefined,
    langCode: "en",
    publishDate: parseDate(chapter.published_at),
    sortingIndex: chapters.length - index,
  }));
}

export function parseChapterPages(body: string): string[] {
  const { is_locked, chapter } = parseResponse<ApiChapterDetails>(body);
  if (is_locked || (chapter && !isFree(chapter))) {
    throw new Error("This chapter is still early access on AsuraScans");
  }

  const pages = (chapter?.pages ?? []).map((page) => page.url).filter((url) => url !== "");
  if (pages.length === 0) throw new Error("No pages found in the response");

  return pages;
}
