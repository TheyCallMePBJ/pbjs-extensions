// SPDX-FileCopyrightText: 2026 TheyCallMePBJ
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { MangaKatana } from "../../src/MangaKatana/main";
import { DOMAIN } from "../../src/MangaKatana/models";
import { testSource } from "./source";

testSource({
  domain: DOMAIN,
  source: MangaKatana,
  mangaId: "centuria.27308",
  title: "Centuria",
  search: "centuria",
  filters: { genres: { action: "included", "martial-arts": "included", adult: "excluded" } },
});
