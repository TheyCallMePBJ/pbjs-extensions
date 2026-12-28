// SPDX-FileCopyrightText: 2023 Netsky
// SPDX-FileCopyrightText: 2026 TheyCallMePBJ
//
// SPDX-License-Identifier: GPL-3.0-or-later

import { ContentRating, type MangaInfo, type SearchResultItem } from "@paperback/types";

import type { TrackedTitle } from "../shared/progress";
import {
  DOMAIN,
  PAGE_SIZE,
  type Manga,
  type MangaPage,
  type PageMetadata,
  type User,
} from "./models";

const MEDIA_TYPES: Record<string, string> = {
  manga: "Manga",
  manhwa: "Manhwa",
  manhua: "Manhua",
  novel: "Novel",
  light_novel: "Light Novel",
  one_shot: "One-shot",
  doujinshi: "Doujinshi",
  oel: "OEL",
};

const PUBLISHING_STATUSES: Record<string, string> = {
  finished: "Finished",
  currently_publishing: "Publishing",
  not_yet_published: "Not Yet Published",
  on_hiatus: "On Hiatus",
  discontinued: "Discontinued",
};

function parseTitles(manga: Manga): { primaryTitle: string; secondaryTitles: string[] } {
  const { en, ja, synonyms = [] } = manga.alternative_titles ?? {};
  const primaryTitle = en || manga.title;
  const titles = new Set([manga.title, ja, ...synonyms]);
  titles.delete(primaryTitle);

  return {
    primaryTitle,
    secondaryTitles: [...titles].filter((title) => title !== undefined && title !== "") as string[],
  };
}

function parseContentRating(manga: Manga): ContentRating {
  switch (manga.nsfw) {
    case "black":
      return ContentRating.ADULT;
    case "gray":
      return ContentRating.MATURE;
    default:
      return ContentRating.EVERYONE;
  }
}

export function parseManga(body: string): Manga {
  const manga = JSON.parse(body) as Manga;
  if (!manga.id || !manga.title) throw new Error("No title found in the response of MyAnimeList");

  return manga;
}

export function parseUser(body: string): User {
  return JSON.parse(body) as User;
}

export function parseMangaList(
  body: string,
  offset: number,
): { items: SearchResultItem[]; metadata: PageMetadata | undefined } {
  const { data, paging } = JSON.parse(body) as MangaPage;

  return {
    items: (data ?? []).map(({ node }) => ({
      mangaId: String(node.id),
      title: parseTitles(node).primaryTitle,
      subtitle: [
        MEDIA_TYPES[node.media_type ?? ""],
        node.num_chapters
          ? `${node.num_chapters} chapters`
          : PUBLISHING_STATUSES[node.status ?? ""],
      ]
        .filter((part) => part !== undefined)
        .join(" · "),
      imageUrl: node.main_picture?.large ?? node.main_picture?.medium ?? "",
      contentRating: parseContentRating(node),
    })),
    metadata: paging?.next ? { offset: offset + PAGE_SIZE } : undefined,
  };
}

export function parseMangaInfo(manga: Manga): MangaInfo {
  const findAuthors = (role: string) =>
    manga.authors
      ?.filter((author) => author.role?.includes(role))
      .map(({ node }) => `${node?.first_name ?? ""} ${node?.last_name ?? ""}`.trim())
      .join(", ") || undefined;
  const additionalInfo: Record<string, string> = {};
  const mediaType = MEDIA_TYPES[manga.media_type ?? ""];
  if (mediaType) additionalInfo.Type = mediaType;
  if (manga.num_chapters) additionalInfo.Chapters = String(manga.num_chapters);
  if (manga.num_volumes) additionalInfo.Volumes = String(manga.num_volumes);

  return {
    ...parseTitles(manga),
    thumbnailUrl: manga.main_picture?.large ?? manga.main_picture?.medium ?? "",
    synopsis: manga.synopsis ?? "",
    contentRating: parseContentRating(manga),
    contentType: manga.media_type?.includes("novel") ? "novel" : "comic",
    author: findAuthors("Story"),
    artist: findAuthors("Art"),
    status: PUBLISHING_STATUSES[manga.status ?? ""],
    rating: manga.mean ? manga.mean / 10 : undefined,
    shareUrl: `${DOMAIN}/manga/${manga.id}`,
    tagGroups: [
      {
        id: "genres",
        title: "Genres",
        tags: (manga.genres ?? []).map(({ id, name }) => ({ id: String(id), title: name })),
      },
    ],
    additionalInfo,
  };
}

export function parseTrackedTitle(manga: Manga): TrackedTitle {
  const status = manga.my_list_status;

  return {
    totalChapters: manga.num_chapters,
    totalVolumes: manga.num_volumes,
    entry: status && {
      chaptersRead: status.num_chapters_read ?? 0,
      volumesRead: status.num_volumes_read ?? 0,
      status: status.is_rereading
        ? "rereading"
        : status.status === "reading" || status.status === "completed"
          ? status.status
          : "other",
    },
  };
}
