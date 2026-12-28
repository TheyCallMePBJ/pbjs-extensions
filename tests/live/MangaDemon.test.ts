// SPDX-FileCopyrightText: 2026 TheyCallMePBJ
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { MangaDemon } from "../../src/MangaDemon/main";
import { DOMAIN } from "../../src/MangaDemon/models";
import { testSource } from "./source";

testSource({
  domain: DOMAIN,
  source: MangaDemon,
  mangaId: "The-Player-That-Can%2527t-Level-Up",
  title: "The Player That Can't Level Up",
  search: "can't level up",
  filters: { genres: ["1", "3"], status: "completed" },
});
