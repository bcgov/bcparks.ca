// Non-breaking space, as a character or any equivalent HTML entity
// (e.g. "&nbsp;", "&#160;", "&#0160;", "&#xA0;", "&#x00a0;")
const NBSP_PATTERN = /&nbsp;|&NonBreakingSpace;|&#0*160;|&#x0*a0;|\u00a0/giu;

// Tags that count as content even without any text, such as media, horizontal
// rules from the editor toolbar, and inline SVG pasted through source editing
const CONTENT_TAG_PATTERN =
  /<(img|iframe|video|audio|embed|object|hr|svg)[\s/>]/iu;

/**
 * Checks whether HTML has no visible content, such as "<p></p>" or
 * "<p>&nbsp;</p>". This only detects content; it doesn't sanitize the HTML.
 * @param {string|null|undefined} html HTML from a rich text field
 * @returns {boolean} True if there is no visible text, media, rule or SVG
 */
function isBlankHtml(html) {
  if (!html) return true;
  if (CONTENT_TAG_PATTERN.test(html)) return false;

  return !html
    .split(/<[^>]*>/u)
    .some((segment) => segment.replace(NBSP_PATTERN, "").trim());
}

/**
 * Builds the full advisory description by wrapping the advisory's own
 * description and appending the description of each linked standard message
 * in the order they were added. Blank descriptions (e.g. "<p></p>") are
 * treated the same as empty ones and skipped. Does not mutate the entity.
 * @param {Object} entity Advisory with `description` and `standardMessages`
 * @returns {string} Combined description HTML, or "" if there is no content
 */
function buildDescriptionWithStandardMessages(entity) {
  const { description = "", standardMessages } = entity;
  let content = isBlankHtml(description) ? "" : `<div>${description}</div>`;
  const messages = (standardMessages ?? []).filter(
    (m) => !isBlankHtml(m.description),
  );
  if (messages.length > 0) {
    content += messages.map((m) => `<div>${m.description}</div>`).join(" ");
  }
  return content.trim();
}

/**
 * Returns a Strapi populate value that also loads the description of each
 * standard message, preserving whatever else the caller asked to populate.
 */
function addStandardMessagesPopulate(populate) {
  const standardMessages = {
    fields: ["description"],
  };

  if (populate === "*") {
    return populate;
  }

  if (!populate) {
    return { standardMessages };
  }

  if (typeof populate === "string" || Array.isArray(populate)) {
    // Keep the array form so dotted paths like "sites.protectedArea" still
    // populate nested relations. Populating standardMessages without a field
    // restriction loads every field the description helper needs.
    const names = typeof populate === "string" ? populate.split(",") : populate;
    const trimmedNames = names
      .map((name) => name.trim())
      .filter((name) => name && name !== "standardMessages");
    return [...trimmedNames, "standardMessages"];
  }

  return { ...populate, standardMessages };
}

module.exports = {
  isBlankHtml,
  buildDescriptionWithStandardMessages,
  addStandardMessagesPopulate,
};
