"use strict";

const {
  isBlankHtml,
  buildDescriptionWithStandardMessages,
} = require("../src/helpers/standardMessages");

describe("isBlankHtml", () => {
  it("treats missing and empty values as blank", () => {
    expect(isBlankHtml(null)).toBe(true);
    expect(isBlankHtml()).toBe(true);
    expect(isBlankHtml("")).toBe(true);
  });

  it("treats markup with no visible text as blank", () => {
    expect(isBlankHtml("<p></p>")).toBe(true);
    expect(isBlankHtml("<p><br></p>")).toBe(true);
    expect(isBlankHtml("  <p> </p>\n<p></p> ")).toBe(true);
  });

  it("treats every non-breaking space encoding as blank", () => {
    expect(isBlankHtml("<p>&nbsp;</p>")).toBe(true);
    expect(isBlankHtml("<p>&NonBreakingSpace;</p>")).toBe(true);
    expect(isBlankHtml("<p>&#160;</p>")).toBe(true);
    expect(isBlankHtml("<p>&#0160;</p>")).toBe(true);
    expect(isBlankHtml("<p>&#xA0;</p>")).toBe(true);
    expect(isBlankHtml("<p>&#x00a0;</p>")).toBe(true);
    expect(isBlankHtml("<p>\u00a0</p>")).toBe(true);
  });

  it("treats text and media as content", () => {
    expect(isBlankHtml("Trail closed.")).toBe(false);
    expect(isBlankHtml("<p>Trail closed.</p>")).toBe(false);
    expect(isBlankHtml("<p>&#1600;</p>")).toBe(false);
    expect(isBlankHtml('<p><img src="map.png" alt="Map"></p>')).toBe(false);
    expect(isBlankHtml('<p><img src="map.png" alt="Map"/></p>')).toBe(false);
  });

  it("treats horizontal rules as content", () => {
    expect(isBlankHtml("<hr>")).toBe(false);
    expect(isBlankHtml("<hr/>")).toBe(false);
    expect(isBlankHtml("<p></p><hr />")).toBe(false);
    expect(isBlankHtml('<HR class="divider">')).toBe(false);
  });

  it("treats inline SVG with shapes as content", () => {
    expect(
      isBlankHtml(
        '<svg width="10" height="10"><circle cx="5" cy="5" r="4"></circle></svg>',
      ),
    ).toBe(false);
    expect(
      isBlankHtml(
        '<p><svg viewBox="0 0 10 10"><path d="M0 0L10 10"/></svg></p>',
      ),
    ).toBe(false);
  });
});

describe("buildDescriptionWithStandardMessages", () => {
  const standardMessages = [{ description: "<p>Boil water before use.</p>" }];

  it("skips a blank custom description", () => {
    expect(
      buildDescriptionWithStandardMessages({
        description: "<p></p>",
        standardMessages,
      }),
    ).toBe("<div><p>Boil water before use.</p></div>");
  });

  it("skips blank standard message descriptions", () => {
    expect(
      buildDescriptionWithStandardMessages({
        description: "<p>Trail closed.</p>",
        standardMessages: [
          { description: "<p>&nbsp;</p>" },
          ...standardMessages,
        ],
      }),
    ).toBe(
      "<div><p>Trail closed.</p></div><div><p>Boil water before use.</p></div>",
    );
  });

  it("keeps descriptions that only contain a horizontal rule or SVG", () => {
    expect(
      buildDescriptionWithStandardMessages({
        description: "<hr>",
        standardMessages: [
          { description: '<svg><rect width="4" height="4"></rect></svg>' },
        ],
      }),
    ).toBe(
      '<div><hr></div><div><svg><rect width="4" height="4"></rect></svg></div>',
    );
  });

  it("returns an empty string when nothing has content", () => {
    expect(
      buildDescriptionWithStandardMessages({
        description: "<p></p>",
        standardMessages: [{ description: "<p></p>" }, { description: null }],
      }),
    ).toBe("");
  });

  it("keeps the existing output for descriptions with content", () => {
    expect(
      buildDescriptionWithStandardMessages({
        description: "<p>Trail closed.</p>",
        standardMessages: [
          { description: "<p>Boil water.</p>" },
          { description: "<p>Bring a map.</p>" },
        ],
      }),
    ).toBe(
      "<div><p>Trail closed.</p></div><div><p>Boil water.</p></div> <div><p>Bring a map.</p></div>",
    );
  });

  it("handles an advisory with no standard messages", () => {
    expect(
      buildDescriptionWithStandardMessages({ description: "<p>Open.</p>" }),
    ).toBe("<div><p>Open.</p></div>");
    expect(buildDescriptionWithStandardMessages({})).toBe("");
  });
});
