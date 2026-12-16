const { getLogger } = require("../../shared/logging");
const { readQueue, removeFromQueue } = require("../../shared/taskQueue");
const { cmsAxios } = require("../../shared/axiosConfig");
const {
  getEntityDocIds,
  getDateTypeMap,
  getParkGateDocIds,
} = require("../utils/helper");
const { dootSplitMessage } = require("./splitMessage");

/**
 * Publishes DOOT date and gate info to Strapi.
 *
 * @returns {Promise<void>} Resolves after processing queued publish tasks
 */
exports.dootPublish = async function () {
  let queue;
  const logger = getLogger();
  let processedTasks;

  // Date types DOOT manages by season type.
  // Each publish contains a full season, so managed types missing from dateRanges are safe to delete.
  const DOOT_MANAGED_DATE_TYPE_NUMBERS = {
    regular: [1, 2, 3, 6, 7, 8], // Gate, Tier 1, Tier 2, Operation, Reservation, Backcountry registration
    winter: [4],
  };

  do {
    processedTasks = [];
    // get items from the queue with the action 'doot publish'
    try {
      queue = await readQueue("doot publish");
    } catch (error) {
      logger.error(
        `dootPublish() failed while retrieving 'doot publish' tasks: ${error}`,
      );
      return;
    }

    for (const message of queue) {
      let jsonData = message?.jsonData;
      let errorProcessingMessage = false;

      // loop through each item in the jsonData array
      if (!Array.isArray(jsonData)) {
        logger.error(
          `dootPublish() expected jsonData to be an array but got: ${typeof jsonData}`,
          message.documentId,
        );
        continue;
      }

      // check if the array contains data from multiple entities. If so, then split
      // it up into separate messages\
      if (jsonData.length > 1) {
        logger.info(
          `Splitting dootpublish task with ${jsonData.length} items into separate messages`,
        );
        try {
          await dootSplitMessage(message);
        } catch (error) {
          logger.error(
            `dootPublish() failed while splitting message: ${error}`,
            message.documentId,
          );
        }
        continue;
      }

      for (const item of jsonData) {
        let protectedAreaDocId, parkAreaDocId, parkFeatureDocId, relationName;
        try {
          ({
            protectedAreaDocId,
            parkAreaDocId,
            parkFeatureDocId,
            relationName,
          } = await getEntityDocIds(item));
        } catch (error) {
          logger.error(
            `dootPublish() failed while retrieving entity IDs: ${error}`,
            message.documentId,
          );
          errorProcessingMessage = true;
          break;
        }

        // Stop if the park, area or feature isn't in Strapi. With no IDs, the
        // gate lookup would match unrelated gates and overwrite or delete them.
        if (!protectedAreaDocId && !parkAreaDocId && !parkFeatureDocId) {
          logger.error(
            `dootPublish() failed: no Strapi entity found for ${relationName ?? "item without orcs, orcsAreaNumber or orcsFeatureNumber"}`,
            message.documentId,
          );
          errorProcessingMessage = true;
          break;
        }

        let parkGateDocIds;
        try {
          parkGateDocIds = await getParkGateDocIds(
            protectedAreaDocId,
            parkAreaDocId,
            parkFeatureDocId,
          );
        } catch (error) {
          logger.error(
            `dootPublish() failed while retrieving park gates: ${error}`,
            message.documentId,
          );
          errorProcessingMessage = true;
          break;
        }

        let singleRelationFix = {};
        if (protectedAreaDocId) {
          singleRelationFix = { parkArea: null, parkFeature: null };
        } else if (parkAreaDocId) {
          singleRelationFix = { protectedArea: null, parkFeature: null };
        } else if (parkFeatureDocId) {
          singleRelationFix = { protectedArea: null, parkArea: null };
        }

        // DOOT currently sends only an empty gateNote placeholder; preserve existing notes.
        if (item.gateInfo) {
          // check the park-gates collection to see if there is an existing record
          // matching the protectedAreaDocId, parkAreaDocId, or parkFeatureDocId
          if (parkGateDocIds.length > 0) {
            // update the existing park-gates record
            const updateData = {
              hasGate: item.gateInfo.hasGate,
              gateOpenHoursStartTime: item.gateInfo.gateOpenTime,
              gateOpenHoursEndTime: item.gateInfo.gateCloseTime,
              gateOpen24Hours: item.gateInfo.gateOpen24Hours,
              gateOpensAtDawn: item.gateInfo.gateOpensAtDawn,
              gateClosesAtDusk: item.gateInfo.gateClosesAtDusk,
              ...singleRelationFix, // clear invalid relations added by human error
              publishedAt: new Date(),
            };
            try {
              await cmsAxios.put(`/api/park-gates/${parkGateDocIds[0]}`, {
                data: updateData,
              });
              logger.info(`Updated park-gates record for ${relationName}`);
            } catch (error) {
              logger.error(
                `dootPublish() failed while updating park-gates: ${error}`,
                message.documentId,
              );
              errorProcessingMessage = true;
              break;
            }
          } else {
            // create a new park-gates record
            const createData = {
              hasGate: item.gateInfo.hasGate,
              gateNote: item.gateInfo.gateNote,
              gateOpenHoursStartTime: item.gateInfo.gateOpenTime,
              gateOpenHoursEndTime: item.gateInfo.gateCloseTime,
              gateOpen24Hours: item.gateInfo.gateOpen24Hours,
              gateOpensAtDawn: item.gateInfo.gateOpensAtDawn,
              gateClosesAtDusk: item.gateInfo.gateClosesAtDusk,
              protectedArea: protectedAreaDocId
                ? protectedAreaDocId
                : undefined,
              parkArea: parkAreaDocId ? parkAreaDocId : undefined,
              parkFeature: parkFeatureDocId ? parkFeatureDocId : undefined,
              publishedAt: new Date(),
            };
            try {
              await cmsAxios.post("/api/park-gates", { data: createData });
              logger.info(`Created new park-gates record for ${relationName}`);
            } catch (error) {
              logger.error(
                `dootPublish() failed while creating park-gates: ${error}`,
                message.documentId,
              );
              errorProcessingMessage = true;
              break;
            }
          }
        } else if (item.seasonType !== "winter") {
          // If gateInfo is not provided in the input, update any existing park-gates records
          // for this entity to indicate no gate info
          // Preserves gateNote because DOOT currently does not manage notes.
          // Winter fee items never include gateInfo (gates are managed with the regular season),
          // so they leave existing park-gates records unchanged.
          if (parkGateDocIds.length > 0) {
            try {
              await cmsAxios.put(`/api/park-gates/${parkGateDocIds[0]}`, {
                data: {
                  hasGate: false,
                  gateOpenHoursStartTime: null,
                  gateOpenHoursEndTime: null,
                  gateOpen24Hours: null,
                  gateOpensAtDawn: null,
                  gateClosesAtDusk: null,
                  ...singleRelationFix, // clear invalid relations added by human error
                  publishedAt: new Date(),
                },
              });

              logger.info(
                `Updated existing park-gates record(s) for ${relationName} to indicate no gate info`,
              );
            } catch (error) {
              logger.error(
                `dootPublish() failed while updating park-gates: ${error}`,
                message.documentId,
              );
              errorProcessingMessage = true;
              break;
            }
          }
        }

        // if there is more than one parkGateId for the entity, delete the extras
        if (parkGateDocIds.length > 1) {
          for (let i = 1; i < parkGateDocIds.length; i++) {
            try {
              await cmsAxios.delete(`/api/park-gates/${parkGateDocIds[i]}`);
              logger.info(
                `Deleted duplicate park-gates record ${parkGateDocIds[i]} for ${relationName}`,
              );
            } catch (error) {
              logger.error(
                `dootPublish() failed while deleting duplicate park-gates: ${error}`,
                message.documentId,
              );
              errorProcessingMessage = true;
              break;
            }
          }
        }

        // delete any existing date ranges for the same operating year and date type
        if (item.operatingYear && (protectedAreaDocId || parkFeatureDocId)) {
          const deleteParams = {
            filters: {
              protectedArea: protectedAreaDocId
                ? { documentId: protectedAreaDocId }
                : undefined,
              parkFeature: parkFeatureDocId
                ? { documentId: parkFeatureDocId }
                : undefined,
              operatingYear: item.operatingYear,
            },
            fields: ["documentId", "sourceDateRangeId"],
            populate: {
              parkDateType: {
                fields: ["dateTypeNumber"],
              },
            },
          };

          let datesToDelete;
          try {
            datesToDelete = await cmsAxios.get("/api/park-dates", {
              params: deleteParams,
            });
          } catch (error) {
            logger.error(
              `dootPublish() failed while retrieving park-dates: ${error}`,
              message.documentId,
            );
            errorProcessingMessage = true;
            break;
          }

          const managedDateTypeNumbers =
            DOOT_MANAGED_DATE_TYPE_NUMBERS[item.seasonType] ?? [];

          // collect incoming sourceDateRangeIds to skip deleting records that can be updated with PUT
          const incomingSourceIds = new Set(
            item.dateRanges
              ?.map((dateRange) => dateRange.id)
              .filter((id) => id != null) || [],
          );

          // Note: sourceDateRangeId is a newer field added to track which DOOT record created
          // each Strapi park-date record. There is no practical backfill capability for existing
          // records. Most 2026 and earlier records therefore have NULL values. Once 2027 dates
          // are published from DOOT, newly generated records will populate this field correctly.
          // The situation will self-correct over time as older date ranges expire and are
          // replaced by new DOOT records.

          // Build a map of sourceDateRangeId -> documentId for existing records that can be updated.
          const existingBySourceId = new Map();
          for (const dateRange of datesToDelete.data.data) {
            if (dateRange.sourceDateRangeId != null) {
              existingBySourceId.set(
                dateRange.sourceDateRangeId,
                dateRange.documentId,
              );
            }
          }

          // Build a map from each Strapi dateTypeNumber to its documentId.
          let dateTypeMap;
          try {
            dateTypeMap = await getDateTypeMap();
          } catch (error) {
            logger.error(
              `dootPublish() failed while retrieving dateTypeMap: ${error}`,
              message.documentId,
            );
            errorProcessingMessage = true;
            break;
          }

          // Validate all dateTypeNumbers before deleting anything,
          // so an invalid payload can't leave the season partially deleted
          const invalidDateRange = item.dateRanges?.find(
            (dootDateRange) => !dateTypeMap.has(dootDateRange.dateTypeNumber),
          );
          if (invalidDateRange) {
            logger.error(
              `dootPublish() failed: Invalid dateTypeNumber ${invalidDateRange.dateTypeNumber} in DOOT data for ${relationName}`,
              message.documentId,
            );
            errorProcessingMessage = true;
            break;
          }

          let deletedCount = 0;
          let createdCount = 0;
          let updatedCount = 0;

          try {
            for (const dateRange of datesToDelete.data.data) {
              if (
                managedDateTypeNumbers.includes(
                  dateRange.parkDateType.dateTypeNumber,
                ) &&
                (dateRange.sourceDateRangeId == null ||
                  !incomingSourceIds.has(dateRange.sourceDateRangeId))
              ) {
                await cmsAxios.delete(
                  `/api/park-dates/${dateRange.documentId}`,
                );
                deletedCount++;
              }
            }
          } catch (error) {
            logger.error(
              `dootPublish() failed while deleting park-dates: ${error}`,
              message.documentId,
            );
            errorProcessingMessage = true;
            break;
          }

          // create new date ranges
          if (item.dateRanges && item.dateRanges.length > 0) {
            try {
              // create/update/delete the date ranges
              for (const dootDateRange of item.dateRanges) {
                const existingDocId =
                  dootDateRange.id != null
                    ? existingBySourceId.get(dootDateRange.id)
                    : undefined;

                // a blank startDate/endDate means the date range was intentionally removed in DOOT,
                // so the matching Strapi record should be deleted rather than saved with
                // blank required fields (which would fail validation and abort the whole message).
                const isBlankDateRange =
                  !dootDateRange.startDate || !dootDateRange.endDate;
                if (isBlankDateRange) {
                  if (existingDocId != null) {
                    await cmsAxios.delete(`/api/park-dates/${existingDocId}`);
                    deletedCount++;
                  }
                  continue;
                }

                const parkDateData = {
                  startDate: dootDateRange.startDate,
                  endDate: dootDateRange.endDate,
                  isActive: dootDateRange.isActive,
                  adminNote: dootDateRange.adminNote,
                  parkDateType: dateTypeMap.get(dootDateRange.dateTypeNumber),
                  isDateAnnual: dootDateRange.isDateAnnual,
                  operatingYear: item.operatingYear,
                  protectedArea: protectedAreaDocId
                    ? protectedAreaDocId
                    : undefined,
                  parkFeature: parkFeatureDocId ? parkFeatureDocId : undefined,
                  publishedAt: new Date(),
                  sourceDateRangeId: dootDateRange.id ?? null,
                };
                if (existingDocId != null) {
                  await cmsAxios.put(`/api/park-dates/${existingDocId}`, {
                    data: parkDateData,
                  });
                  updatedCount++;
                } else {
                  await cmsAxios.post("/api/park-dates", {
                    data: parkDateData,
                  });
                  createdCount++;
                }
              }
              // Log a summary of non-zero park-dates operations
              const summary = [
                deletedCount && `Deleted ${deletedCount}`,
                createdCount && `Created ${createdCount}`,
                updatedCount && `Updated ${updatedCount}`,
              ]
                .filter(Boolean)
                .join(", ");
              if (summary) {
                logger.info(
                  `${summary} park-dates record(s) for ${relationName}.`,
                );
              }
            } catch (error) {
              logger.error(
                `dootPublish() failed while creating park-dates: ${error}`,
                message.documentId,
              );
              errorProcessingMessage = true;
              break;
            }
          }
        }
      }

      if (!errorProcessingMessage) {
        try {
          await removeFromQueue([message.documentId]);
          processedTasks.push(message.documentId);
        } catch (error) {
          logger.error(
            `dootPublish() failed while removing message from queue: ${error}`,
            message.documentId,
          );
          continue;
        }
      }
    }
  } while (processedTasks.length > 0);
};
