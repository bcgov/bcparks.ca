const { addToQueue, removeFromQueue } = require("../../shared/taskQueue");
const { tryGetOrcs } = require("../utils/helper");

/**
 * Splits a "doot publish" task with several items into one task per item, then
 * removes the original task. If any item can't be queued, the original task is
 * kept so it can be retried and detected by the DOOT publishing alert.
 *
 * @param {Object} message The queued task, with documentId and a jsonData array.
 * @returns {Promise<void>} Resolves when the split tasks are queued and the
 *   original is removed.
 * @throws {Error} When an item can't be queued or the original can't be removed.
 */
exports.dootSplitMessage = async function (message) {
  // add the individual items back into the queue
  for (const item of message?.jsonData) {
    // addToQueue logs its own errors and returns false instead of throwing
    const added = await addToQueue(
      {
        data: {
          action: "doot publish",
          numericData: tryGetOrcs(item),
          jsonData: [item],
        },
      },
      message.documentId,
    );

    if (!added) {
      throw new Error(
        "dootPublish() failed adding split message to queue; keeping the original message",
      );
    }
  }

  // all the new messages were added successfully, so remove the original
  // message from the queue
  try {
    await removeFromQueue([message.documentId]);
  } catch (error) {
    throw new Error(
      `dootPublish() failed removing original message from queue: ${error}`,
    );
  }
};
