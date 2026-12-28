// SPDX-FileCopyrightText: 2026 TheyCallMePBJ
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    setupFiles: ["tests/setup.ts"],
    testTimeout: 45_000,
  },
});
