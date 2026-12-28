// SPDX-FileCopyrightText: 2026 TheyCallMePBJ
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { ContentRating, SourceIntents, type ExtensionInfo } from "@paperback/types";

// The name of this directory is the ID of the extension. It matches the 0.8 extension, so don't
// rename it.
export default {
  name: "AsuraScans",
  description: "Extension that pulls content from asurascans.com.",
  version: "1.0.0",
  icon: "icon.png",
  language: "en",
  contentRating: ContentRating.EVERYONE,
  capabilities: [
    SourceIntents.CHAPTER_PROVIDING,
    SourceIntents.CLOUDFLARE_BYPASS_PROVIDING,
    SourceIntents.DISCOVER_SECTION_PROVIDING,
    SourceIntents.SEARCH_RESULT_PROVIDING,
  ],
  badges: [],
  developers: [{ name: "TheyCallMePBJ", github: "https://github.com/TheyCallMePBJ" }],
} satisfies ExtensionInfo;
