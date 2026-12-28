// SPDX-FileCopyrightText: 2026 TheyCallMePBJ
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Chapter, SortingOption, Tag } from "@paperback/types";

export const DOMAIN = "https://asurascans.com";
export const API = "https://api.asurascans.com/api";

export const PAGE_SIZE = 20;

export const SORTING_OPTIONS: SortingOption[] = [
  { id: "latest", label: "Latest Update" },
  { id: "popular", label: "Popularity" },
  { id: "rating", label: "Rating" },
  { id: "newest", label: "Newest" },
];
export const STATUSES: Tag[] = [
  { id: "ongoing", title: "Ongoing" },
  { id: "completed", title: "Completed" },
  { id: "hiatus", title: "Hiatus" },
  { id: "dropped", title: "Dropped" },
];
export const TYPES: Tag[] = [
  { id: "manhwa", title: "Manhwa" },
  { id: "manhua", title: "Manhua" },
  { id: "manga", title: "Manga" },
];

export type SearchMetadata = { genres?: string[]; status?: string; type?: string };

export type ParsedChapter = Omit<Chapter, "sourceManga">;

// API responses, with only the fields that are used

export type ApiGenre = { name: string; slug: string };

export type ApiChapter = {
  number: number;
  title?: string;
  is_premium?: boolean;
  is_locked?: boolean;
  published_at?: string;
};

export type ApiSeries = {
  slug: string;
  title: string;
  alt_titles?: string[] | null;
  description?: string | null;
  cover?: string;
  banner?: string;
  status?: string;
  type?: string;
  author?: string;
  artist?: string;
  rating?: number;
  public_url?: string;
  genres?: ApiGenre[] | null;
  latest_chapters?: ApiChapter[] | null;
};

export type ApiTrendingSeries = {
  slug: string;
  title: string;
  cover_url?: string;
  latest_chapter_number?: number;
};

export type ApiList<T> = { data?: T[] | null; meta?: { has_more?: boolean } };

export type ApiChapterDetails = {
  is_locked?: boolean;
  chapter?: ApiChapter & { pages?: { url: string }[] | null };
};
