// SPDX-FileCopyrightText: 2026 TheyCallMePBJ
//
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Turns a name into an ID. The app only accepts IDs with letters, digits, and ._-@()[]%?#+=/&:
 * and shows an error for the whole title when one of its tags has an ID with something else.
 */
export function createId(name: string): string {
  return encodeURIComponent(name.toLowerCase().replaceAll(" ", "-")).replace(
    /[!'*~]/g,
    (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}
