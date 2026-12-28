// SPDX-FileCopyrightText: 2026 The Inkdex maintainers
// SPDX-FileCopyrightText: 2026 TheyCallMePBJ
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { ContentRating, type ExtensionInfo, SourceIntents } from "@paperback/types";

// The name of this directory is the ID of the extension. It matches the 0.8 extension, so don't
// rename it.
export default {
  name: "AniList",
  description: "Extension that syncs reading progress and lists with anilist.co.",
  version: "2.0.1",
  icon: "icon.png",
  language: "en",
  contentRating: ContentRating.EVERYONE,
  capabilities: [
    SourceIntents.DISCOVER_SECTION_PROVIDING,
    SourceIntents.PROGRESS_PROVIDING,
    SourceIntents.SETTINGS_FORM_PROVIDING,
    SourceIntents.SEARCH_RESULT_PROVIDING,
    SourceIntents.MANAGED_COLLECTION_PROVIDING,
  ],
  badges: [],
  developers: [
    { name: "TheyCallMePBJ", github: "https://github.com/TheyCallMePBJ" },
    {
      name: "Celarye",
      website: "https://celarye.dev",
      github: "https://github.com/Celarye",
    },
  ],
} satisfies ExtensionInfo;
