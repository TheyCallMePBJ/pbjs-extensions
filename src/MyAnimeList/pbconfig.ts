// SPDX-FileCopyrightText: 2023 Netsky
// SPDX-FileCopyrightText: 2026 TheyCallMePBJ
//
// SPDX-License-Identifier: GPL-3.0-or-later

import { ContentRating, SourceIntents, type ExtensionInfo } from "@paperback/types";

// The name of this directory is the ID of the extension. It matches the 0.8 extension, so don't
// rename it.
export default {
  name: "MyAnimeList",
  description: "Extension that syncs reading progress and lists with myanimelist.net.",
  version: "3.0.0",
  icon: "icon.png",
  language: "en",
  contentRating: ContentRating.EVERYONE,
  capabilities: [
    SourceIntents.DISCOVER_SECTION_PROVIDING,
    SourceIntents.MANAGED_COLLECTION_PROVIDING,
    SourceIntents.PROGRESS_PROVIDING,
    SourceIntents.SEARCH_RESULT_PROVIDING,
    SourceIntents.SETTINGS_FORM_PROVIDING,
  ],
  badges: [],
  developers: [
    { name: "TheyCallMePBJ", github: "https://github.com/TheyCallMePBJ" },
    { name: "Netsky", github: "https://github.com/TheNetsky" },
  ],
} satisfies ExtensionInfo;
