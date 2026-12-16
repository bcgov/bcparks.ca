const assert = require("node:assert/strict");

/**
 * Loads the DOOT helper with a mocked cmsAxios that records GET requests.
 *
 * @returns {{helper: object, gets: object[]}} The helper module and recorded GET calls
 */
function loadHelper() {
  const gets = [];
  jest.resetModules();
  jest.doMock("../../shared/axiosConfig", () => ({
    cmsAxios: {
      get: async (url, config) => {
        gets.push({ url, params: config?.params });
        return { data: { data: [{ documentId: "gate-1" }] } };
      },
    },
  }));
  return { helper: require("../utils/helper"), gets };
}

test("getParkGateDocIds refuses to run without an entity documentId", async () => {
  const { helper, gets } = loadHelper();

  await assert.rejects(
    helper.getParkGateDocIds(undefined, undefined, undefined),
    /requires a protectedArea, parkArea or parkFeature documentId/,
  );
  assert.deepEqual(gets, []);
});

test("getParkGateDocIds filters by the provided entity documentId", async () => {
  const { helper, gets } = loadHelper();

  const ids = await helper.getParkGateDocIds("park-1", undefined, undefined);

  assert.deepEqual(ids, ["gate-1"]);
  assert.equal(gets.length, 1);
  assert.equal(gets[0].url, "/api/park-gates");
  assert.deepEqual(gets[0].params.filters.protectedArea, {
    documentId: "park-1",
  });
});
