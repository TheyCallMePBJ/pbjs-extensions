// SPDX-FileCopyrightText: 2026 The Inkdex maintainers
// SPDX-FileCopyrightText: 2026 TheyCallMePBJ
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { MangaInfo, Tag } from "@paperback/types";
import * as cheerio from "cheerio";

import { rateContent } from "../shared/contentRating";
import { createId } from "../shared/id";
import { encodeImageUrl } from "../shared/site";
import {
  ADULT_GENRES,
  MATURE_GENRES,
  WEBTOON_GENRES,
  type ParsedChapter,
  type ParsedTitle,
  type ParsedTitleList,
} from "./models";

// The ID is kept exactly as it is in the link, including its (double) URL encoding. The 0.8
// extension did the same, so titles that were added with it keep working.
function parseMangaId(href: string | undefined): string | undefined {
  return href?.match(/^\/manga\/([^/?#]+)/)?.[1];
}

function parseChapterId(href: string | undefined): string | undefined {
  return href?.match(/chaptered\.php\?(.+)$/)?.[1];
}

function parseDate(text: string): Date | undefined {
  const date = new Date(text.trim());
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function removeDuplicates(titles: ParsedTitle[]): ParsedTitle[] {
  return [...new Map(titles.map((title) => [title.mangaId, title])).values()];
}

// The latest updates, latest translations, and new titles
export function parseUpdateList(body: string): ParsedTitleList {
  const $ = cheerio.load(body);
  if ($("#updates-container").length === 0) throw new Error("No title list found on the page");

  const items = $(".updates-element")
    .toArray()
    .flatMap((element): ParsedTitle[] => {
      // Novels are in the same list, but they aren't supported
      const mangaId = parseMangaId($(".thumb a", element).attr("href"));
      const image = $(".thumb img", element);
      const title = image.attr("title")?.trim();
      if (!mangaId || !title) return [];

      const [link, dateLink] = $(".chap-date", element).first().find("a").toArray();
      const chapterId = parseChapterId($(link).attr("href"));
      return [
        {
          mangaId,
          title,
          imageUrl: encodeImageUrl(image.attr("src")),
          chapter: chapterId
            ? {
                chapterId,
                name: $(link).text().trim(),
                publishDate: parseDate($(dateLink).text()),
              }
            : undefined,
        },
      ];
    });

  return { items: removeDuplicates(items), hasNextPage: hasNextPage($) };
}

// The "Most Viewed Today" carousel on the homepage
export function parseMostViewed(body: string): ParsedTitle[] {
  const $ = cheerio.load(body);
  const carousel = $("h1.section-title:contains('Most Viewed Today')").first().next();
  if (carousel.length === 0) throw new Error("No most viewed titles found on the homepage");

  return parseCovers($, carousel.find(".owl-element").toArray());
}

export function parseAdvancedSearch(body: string): ParsedTitleList {
  const $ = cheerio.load(body);
  if ($("#advanced-content").length === 0) throw new Error("No search results found on the page");

  return { items: parseCovers($, $(".advanced-element").toArray()), hasNextPage: hasNextPage($) };
}

function parseCovers($: cheerio.CheerioAPI, elements: Parameters<typeof $>[0][]): ParsedTitle[] {
  return removeDuplicates(
    elements.flatMap((element) => {
      const mangaId = parseMangaId($(element).find("a").attr("href"));
      const image = $(element).find("img").first();
      const title = image.attr("title")?.trim();

      return mangaId && title
        ? [{ mangaId, title, imageUrl: encodeImageUrl(image.attr("src")) }]
        : [];
    }),
  );
}

// The response is only a list of links, which is empty when there are no results
export function parseTitleSearch(body: string): ParsedTitle[] {
  const $ = cheerio.load(body);

  return removeDuplicates(
    $("a")
      .toArray()
      .flatMap((element) => {
        const mangaId = parseMangaId($(element).attr("href"));
        const title = $(".seach-right > div", element).first().text().trim();

        return mangaId && title
          ? [{ mangaId, title, imageUrl: encodeImageUrl($("img", element).attr("src")) }]
          : [];
      }),
  );
}

export function parseGenres(body: string): Tag[] {
  const $ = cheerio.load(body);
  const genres = $("#genres-container li")
    .toArray()
    .flatMap((element) => {
      const id = $("input.genrespick", element).attr("value");
      const title = $(element).text().trim();

      return id && title ? [{ id, title }] : [];
    });
  if (genres.length === 0) throw new Error("No genres found on the search page");

  return genres;
}

function hasNextPage($: cheerio.CheerioAPI): boolean {
  return $(".pagination a[href]:contains('Next')").length > 0;
}

export function parseMangaDetails(body: string): MangaInfo {
  const $ = cheerio.load(body);

  const primaryTitle = $("#manga-page img").first().attr("alt")?.trim();
  if (!primaryTitle) throw new Error("No title found on the details page");

  const stats = new Map(
    $("#manga-info-stats > div")
      .toArray()
      .map((row) => {
        const [label, value] = $("li", row).toArray();
        return [$(label).text().trim(), $(value).text().trim()];
      }),
  );
  const genres = $(".genres-list li")
    .toArray()
    .map((element) => $(element).text().trim())
    .filter((genre) => genre !== "");
  const rating = parseFloat(stats.get("Rating") ?? "");

  return {
    primaryTitle,
    secondaryTitles: (stats.get("Alternatives") ?? "")
      .split(";")
      .map((title) => title.trim())
      .filter((title) => title !== "" && title !== primaryTitle),
    thumbnailUrl: encodeImageUrl($("#manga-page img").first().attr("src")),
    synopsis: $("div.white-font").first().text().trim(),
    contentRating: rateContent(genres, MATURE_GENRES, ADULT_GENRES),
    isWebtoon: genres.some((genre) => WEBTOON_GENRES.includes(genre)),
    author: stats.get("Author") || undefined,
    status: stats.get("Status") || undefined,
    rating: Number.isNaN(rating) ? undefined : rating / 100,
    tagGroups: [
      {
        id: "genres",
        title: "Genres",
        tags: genres.map((genre) => ({ id: createId(genre), title: genre })),
      },
    ],
  };
}

export function parseChapters(body: string): ParsedChapter[] {
  const $ = cheerio.load(body);
  const elements = $("#chapters-list a.chplinks").toArray();
  // An empty list would remove the chapters, and with them the reading progress
  if (elements.length === 0) throw new Error("No chapters found on the details page");

  return elements.map((element, index) => {
    const chapterId = parseChapterId($(element).attr("href"));
    if (!chapterId) throw new Error("Chapter without an ID on the details page");

    const date = $("span", element).text();
    const name = $(element).text().replace(date, "").trim();
    const [, chapNum, title] = name.match(/^Chapter\s+(\d+(?:\.\d+)?)[\s:-]*(.*)$/i) ?? [];

    return {
      chapterId,
      chapNum: Number(chapNum ?? chapterId.match(/chapter=(\d+(?:\.\d+)?)/)?.[1] ?? 0),
      title: (chapNum === undefined ? name : title) || undefined,
      langCode: "en",
      publishDate: parseDate(date),
      sortingIndex: elements.length - index,
    };
  });
}

export function parseChapterPages(body: string): string[] {
  const $ = cheerio.load(body);
  const pages = $("img.imgholder")
    .toArray()
    .filter((element) => $(element).attr("alt"))
    .map((element) => encodeImageUrl($(element).attr("src") || $(element).attr("data-src")))
    .filter((url) => url !== "");
  if (pages.length === 0) throw new Error("No pages found on the chapter page");

  return pages;
}
