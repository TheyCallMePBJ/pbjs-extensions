# PBJ's Extensions

Extensions for [Paperback](https://paperback.moe) 0.9:

| Extension   | Type    | Website                                      | Directory         |
| ----------- | ------- | -------------------------------------------- | ----------------- |
| MangaDemon  | Source  | [demonicscans.org](https://demonicscans.org) | `src/MangaDemon`  |
| MangaKatana | Source  | [mangakatana.com](https://mangakatana.com)   | `src/MangaKatana` |
| AsuraScans  | Source  | [asurascans.com](https://asurascans.com)     | `src/AsuraScans`  |
| AniList     | Tracker | [anilist.co](https://anilist.co)             | `src/Anilist`     |
| MyAnimeList | Tracker | [myanimelist.net](https://myanimelist.net)   | `src/MyAnimeList` |

## Installing

Add this repository to Paperback 0.9:

```
https://theycallmepbj.github.io/pbjs-extensions
```

Good to know:

- AsuraScans hides early access chapters until they are free.
- Removing a title from a MyAnimeList collection in the app is refused, because it would also delete the progress, score, and notes. Use "Remove from List" in the tracking form of the title instead.

## Setting up AniList

AniList logins need a client ID:

1. Create a client at <https://anilist.co/settings/developer>, with `paperback://anilistAuth` as the redirect URL.
2. Put its ID in `src/Anilist/config.ts`. The ID is public. The client secret isn't needed, so never add it.

## Development

Node.js 24 or newer is needed. `npm install` also installs it for the scripts of this project.

| Command               | What it does                                                           |
| --------------------- | ---------------------------------------------------------------------- |
| `npm run dev`         | Serves the extensions on the local network, and rebuilds on changes    |
| `npm run logcat`      | Shows the logs of the app                                              |
| `npm test`            | Runs the unit tests, without using the network                         |
| `npm run test:sites`  | Checks the three sources thoroughly against their websites             |
| `npm run test:live`   | Runs the test suite of Paperback for all extensions, using the network |
| `npm run conformance` | Checks the types, lint rules, and formatting                           |
| `npm run format`      | Formats all files                                                      |
| `npm run bundle`      | Builds the repository in `bundles`                                     |

To try changes on a device, run `npm run dev` and add `http://<IP address of the computer>:8090` as a repository in the app.

### Structure

Every directory in `src` with a `pbconfig.ts` and a `main.ts` is an extension:

- `pbconfig.ts`: name, version, and capabilities
- `main.ts`: the methods that the app calls
- `parsers.ts`: turns responses of the website into data
- `models.ts`: URLs, options, and types
- `forms.ts`: settings and search filters

`src/shared/site.ts` has the requests and Cloudflare handling of the sources, and `src/shared/progress.ts` the rules for syncing progress of both trackers. AniList keeps the structure of the Inkdex extension that it is based on.

**Don't rename the extension directories, and don't change the format of title and chapter IDs.** The name of the directory is the ID of the extension. All of these match the 0.8 extensions, so that existing libraries can keep working.

### Fixing a broken source

1. Run `npm run test:sites -- MangaDemon` (or another source) to see which part is broken.
2. Compare the page of the website with the selectors in `parsers.ts`. When only the domain changed, update `DOMAIN` in `models.ts`.
3. Fix the parser, and update the example in `tests/unit/parsers.test.ts`.
4. Increase `version` in `pbconfig.ts`, otherwise the app doesn't offer the update.
5. Run `npm run conformance`, `npm test`, and `npm run test:sites`, and push to `main` to publish.

The Inkdex versions of [MangaDemon, MangaKatana](https://github.com/inkdex/general-extensions), and [AniList](https://github.com/inkdex/tracker-extensions) are a good place to look for fixes.

### Publishing

Pushing to `main` publishes to GitHub Pages. This needs "GitHub Actions" as the source in the Pages settings of the repository. Another workflow tests the extensions against the websites every day, and fails when one is broken.

## Credits and license

- [Inkdex](https://github.com/inkdex): the AniList extension, the basis of MangaDemon and MangaKatana, and the project setup (AGPL-3.0-or-later)
- [Netsky](https://github.com/TheNetsky): the original 0.8 extensions, including the tracker that MyAnimeList is based on (GPL-3.0-or-later)
- [Faizan Durrani](https://github.com/FaizanDurrani): the test suite in `src/tests/suite.ts` (MIT)

The project as a whole is licensed under [AGPL-3.0-or-later](LICENSE). Files with another license mention it at the top, with the texts in `LICENSES`. The icons belong to their websites.
