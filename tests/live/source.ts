// SPDX-FileCopyrightText: 2026 TheyCallMePBJ
//
// SPDX-License-Identifier: AGPL-3.0-or-later

// Checks the sources against the real websites, to notice when one of them changed.

import { DiscoverSectionType, type SearchQuery, type SortingOption } from "@paperback/types";
import { beforeAll, expect, test } from "vitest";

import type { AsuraScans } from "../../src/AsuraScans/main";
import type { MangaDemon } from "../../src/MangaDemon/main";
import type { MangaKatana } from "../../src/MangaKatana/main";
import { expectValidIds } from "../ids";

type TestCase = {
  domain: string;
  source: typeof AsuraScans | typeof MangaDemon | typeof MangaKatana;
  // In the format of the 0.8 extension, which is in existing libraries
  mangaId: string;
  title: string;
  search: string;
  filters: Record<string, unknown>;
};

// Only reads the start of the image, some of the servers are slow
async function expectImage(url: string | undefined, domain: string): Promise<void> {
  const response = await fetch(url!, { headers: { referer: `${domain}/` } });
  expect(response.status, url).toBe(200);

  // JPEG, PNG, WebP, or GIF. The content type isn't always set correctly.
  const reader = response.body!.getReader();
  const { value } = await reader.read();
  await reader.cancel();
  const start = String.fromCharCode(...value!.slice(0, 12));
  expect(start, url).toMatch(/^(\xff\xd8\xff|\x89PNG|RIFF[^]{4}WEBP|GIF8)/);
}

export function testSource({ domain, source, mangaId, title, search, filters }: TestCase): void {
  const query = (title: string, metadata?: unknown) =>
    ({ title, metadata }) as SearchQuery<never> & { metadata: never };

  beforeAll(() => source.initialise());

  test("discover sections", async () => {
    for (const section of await source.getDiscoverSections()) {
      const { items, metadata } = await source.getDiscoverSectionItems(section, undefined);
      expect(items.length, section.id).toBeGreaterThan(3);
      expectValidIds([section, items]);
      if (section.type === DiscoverSectionType.genres) continue;

      const ids = items.map((item) => ("mangaId" in item ? item.mangaId : ""));
      expect(new Set(ids).size, section.id).toBe(ids.length);
      expect(items.every((item) => "imageUrl" in item && item.imageUrl.startsWith("https://")));
      if (section.type === DiscoverSectionType.chapterUpdates) {
        expect(items.filter((item) => item.type === "chapterUpdatesCarouselItem")).not.toEqual([]);
      }
      if (metadata) {
        const next = await source.getDiscoverSectionItems(section, metadata as { page: number });
        expect(next.items.length, `${section.id} page 2`).toBeGreaterThan(3);
        expect(next.items[0]).not.toEqual(items[0]);
      }
    }
  });

  test("search by title", async () => {
    const { items } = await source.getSearchResults(query(search), undefined, undefined);
    const result = items.find((item) => item.mangaId === mangaId);
    expect(result?.title).toBe(title);
    await expectImage(result?.imageUrl, domain);
  });

  test("search without results", async () => {
    const { items } = await source.getSearchResults(query("zzqqxxyyvv"), undefined, undefined);
    expect(items).toEqual([]);
  });

  test("search with filters, sorting, and paging", async () => {
    const filtered = await source.getSearchResults(query("", filters), undefined, undefined);
    expect(filtered.items).not.toEqual([]);

    let sorting: SortingOption | undefined;
    if ("getSortingOptions" in source) sorting = (await source.getSortingOptions())[1];
    const first = await source.getSearchResults(query(""), undefined, sorting);
    expect(first.metadata).toEqual({ page: 2 });
    const second = await source.getSearchResults(query(""), { page: 2 }, sorting);
    expect(second.items).not.toEqual([]);
    expect(second.items[0]!.mangaId).not.toBe(first.items[0]!.mangaId);

    const form = await source.getAdvancedSearchForm(query("", filters));
    expect(form.getSections()).not.toEqual([]);
    expectValidIds([filtered.items, first.items, sorting, form.getSections()]);
    expect(form.getSearchQueryMetadata()).toEqual(filters);
  });

  test("details, chapters, and pages", async () => {
    const manga = await source.getMangaDetails(mangaId);
    expect(manga.mangaId).toBe(mangaId);
    expect(manga.mangaInfo.primaryTitle).toBe(title);
    expect(manga.mangaInfo.synopsis.length).toBeGreaterThan(20);
    expect(manga.mangaInfo.tagGroups?.[0]?.tags.length).toBeGreaterThan(0);
    await expectImage(manga.mangaInfo.thumbnailUrl, domain);

    const chapters = await source.getChapters(manga);
    expect(chapters.length).toBeGreaterThan(50);
    expectValidIds([manga, chapters]);
    expect(new Set(chapters.map((chapter) => chapter.chapterId)).size).toBe(chapters.length);
    expect(chapters.every((chapter) => Number.isFinite(chapter.chapNum))).toBe(true);
    expect(chapters.every((chapter) => chapter.publishDate)).toBe(true);

    await Promise.all(
      [chapters.at(0)!, chapters.at(-1)!].map(async (chapter) => {
        const details = await source.getChapterDetails(chapter);
        if (!("pages" in details)) throw new Error("The chapter has no pages");
        expect(details.pages.length, chapter.chapterId).toBeGreaterThan(1);
        expect(new Set(details.pages).size).toBe(details.pages.length);
        await Promise.all([
          expectImage(details.pages.at(0), domain),
          expectImage(details.pages.at(-1), domain),
        ]);
      }),
    );
  });
}
