// SPDX-FileCopyrightText: 2026 TheyCallMePBJ
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Chapter } from "@paperback/types";

export const DOMAIN = "https://mangakatana.com";

// Paths of the lists that are used as discover sections, with the section ID as key
export const LIST_PATHS: Record<string, string> = {
  latest: "latest",
  new: "new-manga",
};

// Genres that make a title mature, adult, or a webtoon
export const MATURE_GENRES = ["ecchi", "gore"];
export const ADULT_GENRES = ["adult", "erotica", "loli", "sexual-violence", "shota"];
export const WEBTOON_GENRES = ["webtoon", "manhwa", "manhua"];

export type SearchMetadata = { genres?: Record<string, "included" | "excluded"> };

export type ParsedTitle = {
  mangaId: string;
  title: string;
  imageUrl: string;
  chapter?: { chapterId: string; name: string };
};

export type ParsedTitleList = { items: ParsedTitle[]; hasNextPage: boolean };

export type ParsedChapter = Omit<Chapter, "sourceManga">;
