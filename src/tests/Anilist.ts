// SPDX-FileCopyrightText: 2026 The Inkdex maintainers
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { type TestLogger } from "@paperback/types";

import { Anilist } from "../Anilist/main.js";
import sourceInfo from "../Anilist/pbconfig.js";
import { TestSuite, registerDefaultTests } from "./suite.js";

export async function runTests(logger: TestLogger) {
  const suite = new TestSuite("Anilist tests", logger);
  //@ts-expect-error mixins error
  registerDefaultTests(suite, Anilist, sourceInfo);

  await suite.run();
}
