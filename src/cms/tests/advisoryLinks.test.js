"use strict";

const { addLinksPopulate } = require("../src/helpers/advisoryLinks");
const { buildPayload } = require("../src/helpers/recSpacePayloadBuilder");
const {
  addStandardMessagesPopulate,
} = require("../src/helpers/standardMessages");

describe("RecSpace payload description links", () => {
  const link = { title: "Trail map", url: "https://example.com/map.pdf" };
  const linkHtml =
    '<p><a href="https://example.com/map.pdf" target="_blank" rel="noopener noreferrer">Trail map</a></p>';

  it("adds links after the description and standard messages", () => {
    expect(
      buildPayload({
        description: "<p>Trail closed.</p>",
        standardMessages: [{ description: "<p>Boil water.</p>" }],
        links: [link],
      }).description,
    ).toBe(
      `<div><p>Trail closed.</p></div><div><p>Boil water.</p></div><div>${linkHtml}</div>`,
    );
  });

  it("sends links when there is no other description", () => {
    expect(
      buildPayload({ description: "<p></p>", links: [link] }).description,
    ).toBe(`<div>${linkHtml}</div>`);
  });

  it("keeps the order of links and skips links without a URL", () => {
    const { description } = buildPayload({
      links: [link, { title: "Empty", url: null }, { title: "B", url: "/b" }],
    });
    expect(description).not.toContain("Empty");
    expect(description.indexOf("Trail map")).toBeLessThan(
      description.indexOf(">B<"),
    );
  });

  it("escapes titles and URLs", () => {
    const { description } = buildPayload({
      links: [{ title: "Maps & <b>rates</b>", url: 'https://a.ca/?a=1&b="2"' }],
    });
    expect(description).toContain("Maps &amp; &lt;b&gt;rates&lt;/b&gt;");
    expect(description).toContain(
      'href="https://a.ca/?a=1&amp;b=&quot;2&quot;"',
    );
  });

  it("leaves the description unchanged when there are no links", () => {
    expect(
      buildPayload({ description: "<p>Open.</p>", links: [] }).description,
    ).toBe("<div><p>Open.</p></div>");
    expect(buildPayload({}).description).toBeNull();
  });
});

describe("addLinksPopulate", () => {
  const populateBoth = (populate) =>
    addLinksPopulate(addStandardMessagesPopulate(populate));
  const both = {
    standardMessages: { fields: ["description"] },
    links: { fields: ["title", "url"] },
  };

  it("loads links for every populate format", () => {
    expect(populateBoth()).toEqual(both);
    expect(populateBoth("*")).toBe("*");
    expect(populateBoth("urgency,links")).toEqual([
      "urgency",
      "standardMessages",
      "links",
    ]);
    expect(populateBoth(["urgency"])).toEqual([
      "urgency",
      "standardMessages",
      "links",
    ]);
    expect(populateBoth({ urgency: true })).toEqual({ urgency: true, ...both });
  });
});
