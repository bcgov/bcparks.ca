const schedule = require("node-schedule");
const dotenv = require("dotenv");
const { exec } = require("child_process");

const { cmsAxios } = require("./shared/axiosConfig");
const { getLogger } = require("./shared/logging");
const { clearTaskErrorsIfQueueEmpty } = require("./shared/taskQueue");
const { batchQueueParks } = require("./elasticsearch/scripts/batchQueueParks");
const { indexParks } = require("./elasticsearch/scripts/indexParks");
const {
  createParkIndex,
  parkIndexExists,
} = require("./elasticsearch/scripts/createParkIndex");
const { queueAll } = require("./elasticsearch/scripts/queueAllParks");
const {
  populateGeoShapes,
} = require("./elasticsearch/scripts/populateGeoShapes");
const {
  triggerAdvisories,
} = require("./advisory-scheduling/scripts/triggerScheduled");
const {
  sendAdvisoryEmails,
} = require("./email-alerts/scripts/sendAdvisoryEmails");
const { sendDootEmails } = require("./email-alerts/scripts/sendDootEmails");
const {
  sendParkNamesEmails,
} = require("./email-alerts/scripts/sendParkNamesEmails");
const { dootPublish } = require("./doot/scripts/publish");
const { publishToRecSpace } = require("./recspace/scripts/publishAdvisories");
const {
  checkSystemAlerts,
} = require("./system-alerts/scripts/checkSystemAlerts");

(async () => {
  dotenv.config({
    path: `.env`,
  });

  // A plain `helm upgrade` (without helm-secrets) leaves Vault references unresolved
  if (process.env.ELASTIC_HOST?.startsWith("ref+vault://")) {
    throw new Error(
      "ELASTIC_HOST is an unresolved Vault reference. Redeploy with `helm secrets --evaluate-templates`.",
    );
  }

  const logger = getLogger();

  let recentAdvisoryEmails = [];
  let recentDootEmails = [];
  let strapiFailures = 0;

  /**
   * Starts the cron job to reindex parks as entries are added to the queuedTasks
   * collection in Strapi
   */

  logger.info("Starting cron scheduler");

  // record pod readiness for health checks when the cron job first starts
  // (use shell command to prevent file locking)
  exec("date +%s > lastrun.txt");

  // run every minute
  schedule.scheduleJob("strapi-cron", "*/1 * * * *", async () => {
    const runningJobs = schedule.scheduledJobs["strapi-cron"].running;
    if (runningJobs > 0) {
      logger.warn(`Skipping the next cron. A previous job is still running.`);
      return;
    }
    try {
      logger.info("Starting cron");

      // Jobs catch their own errors, so on prod, exit after repeated Strapi
      // failures to put the pod in CrashLoopBackOff and trigger a Platform
      // Services alert.
      if (process.env.BCPARKS_ENVIRONMENT === "prod") {
        try {
          await cmsAxios.get("/api/queued-tasks?pagination[limit]=1");
          strapiFailures = 0;
        } catch (error) {
          strapiFailures++;
          logger.error(
            `Strapi check failed (${strapiFailures} in a row): ${error}`,
          );
          if (strapiFailures > 2) {
            process.exit(1);
          }
          return;
        }
      }

      // TODO: The recent-email dedupe lists live in memory and are lost on
      // restart. Move them to the PVC (or Redis for everything?).
      recentAdvisoryEmails = await sendAdvisoryEmails(recentAdvisoryEmails);
      recentDootEmails = await sendDootEmails(recentDootEmails);

      await sendParkNamesEmails();
      await populateGeoShapes({ silent: true });
      await batchQueueParks();
      if (!(await parkIndexExists())) {
        logger.warn(
          "The Elasticsearch index is missing. It will be recreated and repopulated",
        );
        await createParkIndex();
        await queueAll();
        // the cron job and the one-time indexing tasks process the queue in opposite order
        // to avoid duplication of effort
        await indexParks({ descending: true });
      } else {
        await indexParks();
      }
      // run this task AFTER indexing parks. Changes to advisories will cause affected
      // parks to be re-indexed a second time. This gives a 1 minute buffer to ensure
      // that all the lifecycle hooks and postgres replication have completed before
      // sending data to Elasticsearch (See CMS-239 for details.)
      await triggerAdvisories();

      await dootPublish();
      await publishToRecSpace();
      await checkSystemAlerts();
      await clearTaskErrorsIfQueueEmpty();

      // record pod liveness for health check every time the job runs
      // (use shell command to prevent file locking)
      exec("date +%s > lastrun.txt");
    } catch (error) {
      logger.error(`Error running cron task: ${error}`);
      // Each step handles its own errors, so this one is unexpected. Exit now.
      // The health check would take ~16 minutes to restart the pod, and
      // restarts over 10 minutes apart never trigger CrashLoopBackOff.
      process.exit(1);
    }
  });
})();
