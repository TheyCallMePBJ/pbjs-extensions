// SPDX-FileCopyrightText: 2026 TheyCallMePBJ
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { expect } from "vitest";

// The rule of the app, which the test suite of Paperback doesn't check
const VALID_ID = /^[A-Za-z0-9._\-@()[\]%?#+=/&:]+$/;

/** Checks all IDs inside of a value that is passed to the app. */
export function expectValidIds(value: unknown, path = "", visited = new Set<unknown>()): void {
  if (typeof value !== "object" || value === null || visited.has(value)) return;
  visited.add(value);

  for (const [key, child] of Object.entries(value)) {
    const childPath = `${path}.${key}`;
    if (/^(id|\w+Id)$/.test(key) && typeof child === "string") {
      expect(child, `Invalid ID at ${childPath}`).toMatch(VALID_ID);
    }
    expectValidIds(child, childPath, visited);
  }
}
