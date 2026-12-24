const { escape } = require("lodash");

/**
 * Appends an advisory's links (uploaded files and URLs) to the end of its
 * description, in the order they were added. Links without a URL are skipped.
 * @param {string} description Description HTML, including standard messages
 * @param {Array<{title: string, url: string}>} [links] Advisory links
 * @returns {string} Combined description HTML, or "" if there is no content
 */
function appendLinksToDescription(description, links) {
  const linksHtml = (links ?? [])
    .filter((link) => link.url)
    .map(
      ({ title, url }) =>
        `<p><a href="${escape(url)}" target="_blank" rel="noopener noreferrer">${escape(title || url)}</a></p>`,
    )
    .join("");

  return linksHtml ? `${description}<div>${linksHtml}</div>` : description;
}

/**
 * Adds links to the populate value returned by addStandardMessagesPopulate(),
 * preserving whatever else the caller asked to populate.
 * @param {string|string[]|Object} populate "*", an array of names or an object
 * @returns {string|string[]|Object} Populate value that also loads the links
 */
function addLinksPopulate(populate) {
  if (populate === "*") {
    return populate;
  }

  if (Array.isArray(populate)) {
    return [...populate.filter((name) => name !== "links"), "links"];
  }

  return { ...populate, links: { fields: ["title", "url"] } };
}

module.exports = {
  addLinksPopulate,
  appendLinksToDescription,
};
