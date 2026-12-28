// SPDX-FileCopyrightText: 2026 The Inkdex maintainers
// SPDX-FileCopyrightText: 2026 TheyCallMePBJ
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Chapter, SortingOption, Tag } from "@paperback/types";

export const DOMAIN = "https://demonicscans.org";

// Values of the "status" and "orderby" fields on /advanced.php. The latter have a space instead of
// the underscore, but the app doesn't accept that in IDs.
export const STATUSES: Tag[] = [
  { id: "all", title: "All" },
  { id: "ongoing", title: "Ongoing" },
  { id: "completed", title: "Completed" },
];
export const SORTING_OPTIONS: SortingOption[] = [
  { id: "VIEWS_DESC", label: "Top Views" },
  { id: "ID_DESC", label: "Recently Added" },
  { id: "NAME_ASC", label: "A to Z" },
];

// Paths of the lists that are used as discover sections, with the section ID as key
export const LIST_PATHS: Record<string, string> = {
  latest: "lastupdates.php",
  translations: "translationlist.php",
  new: "newmangalist.php",
};

// Genres that make a title mature, adult, or a webtoon
export const MATURE_GENRES = ["Ecchi", "Mature"];
export const ADULT_GENRES = ["Smut"];
export const WEBTOON_GENRES = ["Webtoons", "Murim"];

export type SearchMetadata = { genres?: string[]; status?: string };

export type ParsedTitle = {
  mangaId: string;
  title: string;
  imageUrl: string;
  chapter?: { chapterId: string; name: string; publishDate?: Date };
};

export type ParsedTitleList = { items: ParsedTitle[]; hasNextPage: boolean };

export type ParsedChapter = Omit<Chapter, "sourceManga">;
