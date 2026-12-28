// SPDX-FileCopyrightText: 2026 The Inkdex maintainers
// SPDX-FileCopyrightText: 2026 TheyCallMePBJ
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { MangaInfo, Tag } from "@paperback/types";
import * as cheerio from "cheerio";

import { rateContent } from "../shared/contentRating";
import {
  ADULT_GENRES,
  MATURE_GENRES,
  WEBTOON_GENRES,
  type ParsedChapter,
  type ParsedTitle,
  type ParsedTitleList,
} from "./models";

function lastPathComponent(url: string | undefined): string {
  return url?.split("/").pop() ?? "";
}

function parseItems($: cheerio.CheerioAPI, listSelector: string): ParsedTitle[] {
  const items = $(`${listSelector} .item`)
    .toArray()
    .flatMap((element): ParsedTitle[] => {
      const link = $(".title a", element).first();
      const mangaId = lastPathComponent(link.attr("href"));
      const title = link.text().trim();
      if (!mangaId || !title) return [];

      const image = $(".wrap_img img", element).first();
      const chapter = $(".chapter a", element).first();
      const chapterId = lastPathComponent(chapter.attr("href"));
      return [
        {
          mangaId,
          title,
          imageUrl: image.attr("src") ?? image.attr("lazy-src") ?? "",
          chapter: chapterId ? { chapterId, name: chapter.text().trim() } : undefined,
        },
      ];
    });

  return [...new Map(items.map((item) => [item.mangaId, item])).values()];
}

export function parseHomepageList(body: string, id: string): ParsedTitle[] {
  const items = parseItems(cheerio.load(body), `#${id}`);
  if (items.length === 0) throw new Error(`No titles found in ${id} on the homepage`);

  return items;
}

export function parseTitleList(body: string): ParsedTitleList {
  const $ = cheerio.load(body);

  // A search with a single result redirects to the details page of that title
  const url = $('meta[property="og:url"]').attr("content") ?? "";
  if (url.includes("/manga/")) {
    return {
      items: [
        {
          mangaId: lastPathComponent(url),
          title: parseTitle($),
          imageUrl: parseCover($),
        },
      ],
      hasNextPage: false,
    };
  }

  if ($("#book_list").length === 0) throw new Error("No title list found on the page");
  return {
    items: parseItems($, "#book_list"),
    hasNextPage: $("ul.uk-pagination a.next").length > 0,
  };
}

export function parseGenres(body: string): Tag[] {
  const $ = cheerio.load(body);
  const genres = $('input[name="include_genre_chk"]')
    .toArray()
    .flatMap((element) => {
      const id = $(element).attr("value");
      const title = $(element).closest(".item").find(".name").text().trim();

      return id && title ? [{ id, title }] : [];
    });
  if (genres.length === 0) throw new Error("No genres found on the genres page");

  return genres;
}

function parseTitle($: cheerio.CheerioAPI): string {
  const title = $("h1.heading").first().text().trim();
  if (!title) throw new Error("No title found on the details page");

  return title;
}

// The website also offers AVIF covers, but not every iOS version can show them
function parseCover($: cheerio.CheerioAPI): string {
  return $("#single_book .cover img").attr("src") ?? "";
}

export function parseMangaDetails(body: string): MangaInfo {
  const $ = cheerio.load(body);

  const primaryTitle = parseTitle($);
  const secondaryTitles = $(".alt_name")
    .text()
    .split(";")
    .map((title) => title.trim())
    .filter((title) => title !== "" && title !== primaryTitle);
  const genres = $("#single_book .genres a")
    .toArray()
    .map((element) => ({
      id: lastPathComponent($(element).attr("href")),
      title: $(element).text().trim(),
    }));

  return {
    primaryTitle,
    secondaryTitles: [...new Set(secondaryTitles)],
    thumbnailUrl: parseCover($),
    synopsis: $("#single_book ~ .summary > p, .summary > p").first().text().trim(),
    contentRating: rateContent(
      genres.map(({ id }) => id),
      MATURE_GENRES,
      ADULT_GENRES,
    ),
    isWebtoon: genres.some(({ id }) => WEBTOON_GENRES.includes(id)),
    author:
      $("a.author")
        .toArray()
        .map((element) => $(element).text().trim())
        .join(", ") || undefined,
    status: $(".value.status").text().trim() || undefined,
    tagGroups: [{ id: "genres", title: "Genres", tags: genres }],
  };
}

export function parseChapters(body: string): ParsedChapter[] {
  const $ = cheerio.load(body);
  const elements = $(".chapters tr:has(.chapter)").toArray();
  // An empty list would remove the chapters, and with them the reading progress
  if (elements.length === 0) throw new Error("No chapters found on the details page");

  return elements.map((element, index) => {
    const link = $(".chapter a", element).first();
    const chapterId = lastPathComponent(link.attr("href"));
    if (!chapterId) throw new Error("Chapter without an ID on the details page");

    const name = link.text().trim();
    // Such as "Volume 2 Chapter 10.5: The Title"
    const volume = name.match(/\bVol(?:ume)?\.?\s*(\d+)/i)?.[1];
    const title = name.match(/Chapter\s+[\d.]+\s*[:-]\s*(.+)$/i)?.[1];
    // Such as "Dec-28-2026"
    const [month, day, year] = $(".update_time", element).text().trim().split("-");
    const publishDate = new Date(`${month} ${day}, ${year}`);

    return {
      chapterId,
      chapNum: Number(chapterId.match(/c(\d+(?:\.\d+)?)/)?.[1] ?? 0),
      volume: volume ? Number(volume) : undefined,
      title: title ?? (/chapter/i.test(name) ? undefined : name || undefined),
      langCode: "en",
      publishDate: Number.isNaN(publishDate.getTime()) ? undefined : publishDate,
      sortingIndex: elements.length - index,
    };
  });
}

// The images are in one of multiple JavaScript arrays, the others have fewer images. The names of
// the arrays change from time to time, so they aren't used.
export function parseChapterPages(body: string): string[] {
  const arrays = [...body.matchAll(/var\s+\w+\s*=\s*\[([^\]]*)\]/g)].map((match) =>
    [...match[1]!.matchAll(/['"](https?:\/\/[^'"]+)['"]/g)].map((url) => url[1]!),
  );
  const pages = arrays.reduce(
    (longest, urls) => (urls.length > longest.length ? urls : longest),
    [],
  );
  if (pages.length === 0) throw new Error("No pages found on the chapter page");

  return pages;
}
