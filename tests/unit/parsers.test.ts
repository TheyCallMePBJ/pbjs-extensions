// SPDX-FileCopyrightText: 2026 TheyCallMePBJ
//
// SPDX-License-Identifier: AGPL-3.0-or-later

// Small copies of the markup that the parsers rely on. When a website changes, update these along
// with the parser.

import { ContentRating } from "@paperback/types";
import { expect, test } from "vitest";

import * as asura from "../../src/AsuraScans/parsers";
import * as demon from "../../src/MangaDemon/parsers";
import * as katana from "../../src/MangaKatana/parsers";
import { createId } from "../../src/shared/id";
import { expectValidIds } from "../ids";

const demonUpdate = (href: string, title: string) => `
  <div class="updates-element"><div class="thumb"><a href="${href}">
    <img src="https://img.test/${title}.webp" title="${title}" alt="${title};;Other"></a></div>
    <div class="chap-date"><div><a href="chaptered.php?manga=3&chapter=47">Chapter 47</a></div>
    <div><a href="chaptered.php?manga=3&chapter=47">2026-12-27</a></div></div></div>`;

test("MangaDemon: lists keep the encoded IDs of the 0.8 extension and skip novels", () => {
  const { items, hasNextPage } = demon.parseUpdateList(`
    <div class="pagination"><ul><a href="/lastupdates.php?list=3"><li>Next</li></a></ul></div>
    <div id="updates-container">${demonUpdate("/manga/Can%2527t-Stop", "Can't Stop")}
    ${demonUpdate("/novel/Some-Novel", "Some Novel")}</div>`);

  expect(hasNextPage).toBe(true);
  expect(items).toEqual([
    {
      mangaId: "Can%2527t-Stop",
      title: "Can't Stop",
      imageUrl: "https://img.test/Can't%20Stop.webp",
      chapter: {
        chapterId: "manga=3&chapter=47",
        name: "Chapter 47",
        publishDate: new Date("2026-12-27"),
      },
    },
  ]);
  expect(() => demon.parseUpdateList("<html></html>")).toThrow("No title list found");
});

test("MangaDemon: chapters and pages", () => {
  const row = (chapter: string, name: string) =>
    `<li><a href="/chaptered.php?manga=3&chapter=${chapter}" class="chplinks"> ${name}
      <span>2026-12-27</span></a></li>`;
  const chapters = demon.parseChapters(
    `<div id="chapters-list">${row("10.5", "Chapter 10.5")}${row("1", "Chapter 1 - The Start")}</div>`,
  );
  expect(chapters.map(({ chapterId, chapNum, title }) => [chapterId, chapNum, title])).toEqual([
    ["manga=3&chapter=10.5", 10.5, undefined],
    ["manga=3&chapter=1", 1, "The Start"],
  ]);
  expect(() => demon.parseChapters("<html></html>")).toThrow("No chapters found");

  expect(
    demon.parseChapterPages(
      `<img class="imgholder" alt="A 1" src="https://img.test/a b/1.webp?v=1"><img class="imgholder" src="/ad.png">`,
    ),
  ).toEqual(["https://img.test/a%20b/1.webp?v=1"]);
});

test("MangaDemon: details", () => {
  const row = (label: string, value: string) => `<div><li>${label}</li><li>${value}</li></div>`;
  expect(
    demon.parseMangaDetails(`<div id="manga-page"><img src="https://img.test/ A.webp" alt="A"></div>
      <div class="genres-list"><li> Action </li><li>Smut</li></div>
      <div class="white-font"> Synopsis </div>
      <div id="manga-info-stats">${row("Author", "Someone")}${row("Rating", "95%")}
      ${row("Status", "Ongoing")}${row("Alternatives", "B; C")}</div>`),
  ).toMatchObject({
    primaryTitle: "A",
    secondaryTitles: ["B", "C"],
    thumbnailUrl: "https://img.test/%20A.webp",
    synopsis: "Synopsis",
    contentRating: ContentRating.ADULT,
    author: "Someone",
    status: "Ongoing",
    rating: 0.95,
  });
});

const url = "https://mangakatana.com/manga/title.12";

test("rates titles by their genres, because the app blurs mature covers", () => {
  const rateDemon = (genre: string) =>
    demon.parseMangaDetails(`<div id="manga-page"><img src="a.webp" alt="A"></div>
      <div class="genres-list"><li>Action</li><li>${genre}</li></div>`).contentRating;
  const rateKatana = (genre: string) =>
    katana.parseMangaDetails(`<h1 class="heading">A</h1><div id="single_book"><div class="genres">
      <a href="https://mangakatana.com/genre/${genre}">${genre}</a></div></div>`).contentRating;

  expect(["Comedy", "Ecchi", "Smut"].map(rateDemon)).toEqual(["SAFE", "MATURE", "ADULT"]);
  expect(["comedy", "ecchi", "erotica"].map(rateKatana)).toEqual(["SAFE", "MATURE", "ADULT"]);
});

test("MangaKatana: lists, and the redirect of a single result", () => {
  const list = katana.parseTitleList(`<div id="book_list"><div class="item">
    <div class="wrap_img"><a href="${url}"><picture><source srcset="a.webp"><img src="a.jpg"></picture></a></div>
    <h3 class="title"><a href="${url}">Title</a><span> - Update chapter 5</span></h3>
    <div class="chapter"><a href="${url}/c5">Chapter 5</a></div></div></div>
    <ul class="uk-pagination"><li><a class="next page-numbers" href="/page/2">&gt;</a></li></ul>`);
  expect(list).toEqual({
    items: [
      {
        mangaId: "title.12",
        title: "Title",
        imageUrl: "a.jpg",
        chapter: { chapterId: "c5", name: "Chapter 5" },
      },
    ],
    hasNextPage: true,
  });

  const single = katana.parseTitleList(`<meta property="og:url" content="${url}">
    <h1 class="heading">Title</h1><div id="single_book"><div class="cover"><img src="a.jpg"></div></div>`);
  expect(single).toEqual({
    items: [{ mangaId: "title.12", title: "Title", imageUrl: "a.jpg" }],
    hasNextPage: false,
  });
});

test("MangaKatana: chapters and pages", () => {
  const row = (id: string, name: string) => `<tr><td><div class="chapter"><a href="${url}/${id}">
    ${name}</a></div></td><td><div class="update_time">Dec-28-2026</div></td></tr>`;
  const chapters = katana.parseChapters(
    `<div class="chapters"><table>${row("c10.5", "Volume 2 Chapter 10.5: Extra")}${row("c1", "Chapter 1")}</table></div>`,
  );
  expect(chapters).toMatchObject([
    { chapterId: "c10.5", chapNum: 10.5, volume: 2, title: "Extra", sortingIndex: 2 },
    { chapterId: "c1", chapNum: 1, volume: undefined, title: undefined, sortingIndex: 1 },
  ]);
  expect(chapters[0]!.publishDate?.getFullYear()).toBe(2026);

  // The names of the arrays change, and the first one is incomplete
  const script =
    "var abc=['https://i/0.jpg',];var x=[];var def=['https://i/0.jpg','https://i/1.jpg',];";
  expect(katana.parseChapterPages(script)).toEqual(["https://i/0.jpg", "https://i/1.jpg"]);
  expect(() => katana.parseChapterPages("var x=[];")).toThrow("No pages found");
});

test("AsuraScans: hides early access chapters", () => {
  const chapters = [
    { id: 30, number: 3, is_premium: true },
    { id: 10, number: 1 },
    { id: 20, number: 1.5, title: "Extra", published_at: "2026-12-27T00:00:00Z" },
  ];
  const body = (data: unknown) => JSON.stringify({ data });

  expect(asura.parseChapters(body(chapters))).toMatchObject([
    { chapterId: "1.5", chapNum: 1.5, title: "Extra", sortingIndex: 2 },
    { chapterId: "1", chapNum: 1, sortingIndex: 1 },
  ]);
  expect(() => asura.parseChapters(body([chapters[0]]))).toThrow("early access");
  expect(() => asura.parseChapters(body([]))).toThrow("No chapters found");
  expect(
    asura.parseSeriesList(
      body([{ slug: "a", title: "A &amp; B", cover: "a.webp", latest_chapters: chapters }]),
    ).items[0],
  ).toMatchObject({ title: "A & B", subtitle: "Chapter 1", chapter: { chapterId: "1" } });
});

test("AsuraScans: details and pages, with and without the additional data object", () => {
  const details = {
    series: {
      slug: "a",
      title: "A",
      type: "manhwa",
      rating: 9,
      description: "<p>One</p><p>Two</p>",
    },
  };
  const pages = { chapter: { id: 1, number: 1, pages: [{ url: "https://i/1.webp" }] } };

  for (const wrap of [(value: unknown) => value, (value: unknown) => ({ data: value })]) {
    expect(asura.parseMangaDetails(JSON.stringify(wrap(details)))).toMatchObject({
      primaryTitle: "A",
      synopsis: "One\nTwo",
      rating: 0.9,
      isWebtoon: true,
    });
    expect(asura.parseChapterPages(JSON.stringify(wrap(pages)))).toEqual(["https://i/1.webp"]);
  }
});

test("creates IDs that the app accepts", () => {
  expect(createId("Our Translation")).toBe("our-translation");
  expect(createId("Boys' Love!")).toBe("boys%27-love%21");
  for (const id of ["Our Translation", "Boys' Love! *~", '漫画, "new"']) {
    expect(() => expectValidIds({ id })).toThrow("Invalid ID");
    expectValidIds({ id: createId(id) });
  }

  expectValidIds(
    demon.parseMangaDetails(`<div id="manga-page"><img src="a.webp" alt="A"></div>
      <div class="genres-list"><li>Our Translation</li><li>Martial Arts</li></div>`),
  );
});
