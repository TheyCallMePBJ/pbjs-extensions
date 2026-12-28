// SPDX-FileCopyrightText: 2026 The Inkdex maintainers
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { type TestLogger } from "@paperback/types";

import { MyAnimeList } from "../MyAnimeList/main.js";
import sourceInfo from "../MyAnimeList/pbconfig.js";
import { TestSuite, registerDefaultTests } from "./suite.js";

export async function runTests(logger: TestLogger) {
  const suite = new TestSuite("MyAnimeList tests", logger);
  registerDefaultTests(suite, MyAnimeList, sourceInfo);

  await suite.run();
}
