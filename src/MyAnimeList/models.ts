// SPDX-FileCopyrightText: 2023 Netsky
// SPDX-FileCopyrightText: 2026 TheyCallMePBJ
//
// SPDX-License-Identifier: GPL-3.0-or-later

import type { SortingOption, Tag } from "@paperback/types";

export const DOMAIN = "https://myanimelist.net";
export const API = "https://api.myanimelist.net/v2";
export const AUTHORIZE_URL = `${DOMAIN}/v1/oauth2/authorize`;
export const TOKEN_URL = `${DOMAIN}/v1/oauth2/token`;

// Registered at https://myanimelist.net/apiconfig. It isn't a secret.
export const CLIENT_ID = "c537b0a64d24021367b5367414821be2";
export const REDIRECT_URL = "paperback://malAuth";

export const PAGE_SIZE = 30;

export type ListStatusId = "reading" | "plan_to_read" | "completed" | "on_hold" | "dropped";

export const LIST_STATUSES: (Tag & { id: ListStatusId })[] = [
  { id: "reading", title: "Reading" },
  { id: "plan_to_read", title: "Plan to Read" },
  { id: "completed", title: "Completed" },
  { id: "on_hold", title: "On Hold" },
  { id: "dropped", title: "Dropped" },
];

// The ranking types of the API, used when searching without a title
export const RANKINGS: SortingOption[] = [
  { id: "bypopularity", label: "Popularity" },
  { id: "all", label: "Score" },
  { id: "favorite", label: "Favorites" },
];

export type PageMetadata = { offset: number };

// What is saved in the keychain, in the same format as the 0.8 extension
export type Session = {
  access_token: string;
  refresh_token?: string;
  // Despite its name this is when the access token expires, in seconds since the epoch
  expires_in: number;
};

// API responses, with only the fields that are requested

export type TokenResponse = {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
};

export type User = { id: number; name: string };

export type ListStatus = {
  status?: ListStatusId;
  score?: number;
  num_volumes_read?: number;
  num_chapters_read?: number;
  is_rereading?: boolean;
  num_times_reread?: number;
  comments?: string;
  updated_at?: string;
};

export type Manga = {
  id: number;
  title: string;
  main_picture?: { medium?: string; large?: string } | null;
  alternative_titles?: { synonyms?: string[]; en?: string; ja?: string } | null;
  synopsis?: string;
  mean?: number;
  nsfw?: "white" | "gray" | "black" | null;
  media_type?: string;
  status?: string;
  genres?: { id: number; name: string }[];
  // Zero when unknown
  num_volumes?: number;
  num_chapters?: number;
  authors?: { node?: { first_name?: string; last_name?: string }; role?: string }[];
  my_list_status?: ListStatus;
};

export type MangaPage = {
  data?: { node: Manga; list_status?: ListStatus }[];
  paging?: { next?: string };
};

export const LIST_FIELDS = "alternative_titles,media_type,nsfw,num_chapters,status,mean";
export const DETAIL_FIELDS =
  "alternative_titles,synopsis,mean,nsfw,media_type,status,genres,num_volumes,num_chapters," +
  "authors{first_name,last_name}";
export const TRACKING_FIELDS =
  "num_volumes,num_chapters,my_list_status{num_times_reread,comments,is_rereading}";
