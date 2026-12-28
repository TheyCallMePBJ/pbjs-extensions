// SPDX-FileCopyrightText: 2026 TheyCallMePBJ
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { ApplicationPolyfill } from "@paperback/runtime-polyfills";

// The app provides this global to extensions
Object.assign(globalThis, { Application: ApplicationPolyfill() });
