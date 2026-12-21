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
