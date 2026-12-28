// SPDX-FileCopyrightText: 2026 TheyCallMePBJ
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { ContentRating } from "@paperback/types";

/**
 * Rates a title by its genres. The app blurs the covers of mature and adult titles in the library,
 * so only titles that need it should get these ratings.
 */
export function rateContent(
  genres: string[],
  matureGenres: string[],
  adultGenres: string[],
): ContentRating {
  if (genres.some((genre) => adultGenres.includes(genre))) return ContentRating.ADULT;
  if (genres.some((genre) => matureGenres.includes(genre))) return ContentRating.MATURE;
  return ContentRating.EVERYONE;
}
