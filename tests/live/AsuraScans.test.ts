// SPDX-FileCopyrightText: 2026 TheyCallMePBJ
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { AsuraScans } from "../../src/AsuraScans/main";
import { DOMAIN } from "../../src/AsuraScans/models";
import { testSource } from "./source";

testSource({
  domain: DOMAIN,
  source: AsuraScans,
  mangaId: "overgeared",
  title: "Overgeared",
  search: "overgeared",
  filters: { genres: ["action", "comedy"], status: "completed", type: "manhwa" },
});
