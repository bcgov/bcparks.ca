#!/usr/bin/env bash
# Creates the pgBackRest and storage alerts in Sysdig Monitor. See ALERTS.md.
# The notification channel must already exist: the API refuses to create channels.
# Usage:
#   read -s SYSDIG_TOKEN && export SYSDIG_TOKEN   # paste the API token for TEAM below
#   DRY_RUN=1 ./create-alerts.sh                   # print what would be sent
#   ./create-alerts.sh                             # create the alerts
# Safe to re-run: an alert whose name already exists is skipped.
set -euo pipefail

# Project settings: the only lines that differ between bcparks.ca and the staff portal
TEAM=c1643c-team
CHANNEL="bcparks.ca alerts"
NAMESPACE=c1643c-prod
NAME_PREFIX=""
POSTGRES_PODS=3

API=https://app.sysdigcloud.com
DRY_RUN=${DRY_RUN:-}

: "${SYSDIG_TOKEN:?Set SYSDIG_TOKEN first: read -s SYSDIG_TOKEN && export SYSDIG_TOKEN}"

api() {
  local out
  # The token header is read from a file descriptor so it never appears in the process list
  if ! out=$(curl -sS --fail-with-body -H @<(printf 'Authorization: Bearer %s\n' "$SYSDIG_TOKEN") -H "Content-Type: application/json" "$@"); then
    echo "Request failed: $*" >&2
    echo "$out" >&2
    exit 1
  fi
  echo "$out"
}

# Refuse to run with a token for another team
me=$(api "$API/api/user/me")
team=$(jq -r '.user.currentTeam as $t | .user.teamRoles[] | select(.teamId == $t) | .teamName' <<<"$me")
if [ "$team" != "$TEAM" ]; then
  echo "The token is for '$team', not '$TEAM'. Get the API token while $TEAM is the current team." >&2
  exit 1
fi
echo "Token is for $TEAM"

# The API refuses to create channels (403), so the channel is made in the UI
channel_id=$(api "$API/api/notificationChannels" | jq -r --arg n "$CHANNEL" '.notificationChannels[] | select(.name == $n and .type == "EMAIL" and .enabled) | .id' | head -n1)
if [ -z "$channel_id" ]; then
  echo "No enabled '$CHANNEL' email channel in $TEAM. Create or enable it in Settings → Notification Channels, then re-run." >&2
  exit 1
fi
echo "Using channel '$CHANNEL' ($channel_id)"

existing=$(api "$API/api/v2/alerts" | jq -r '.alerts[].name')

# Alerts: name, severity, duration in seconds, query, description
jq -c '.[]' <<EOF | while read -r alert; do
[
  {
    "name": "${NAME_PREFIX}pgBackRest backup Job failed",
    "severity": "high",
    "duration": 600,
    "query": "max by (kube_cronjob_name, kube_job_name) (kube_job_failed{kube_namespace_name=\"${NAMESPACE}\", kube_cronjob_name=~\".+-repo[12]-(full|incr)\"}) > 0 unless on (kube_cronjob_name, kube_job_name) max by (kube_cronjob_name, kube_job_name) (kube_job_status_completion_time{kube_namespace_name=\"${NAMESPACE}\", kube_cronjob_name=~\".+-repo[12]-(full|incr)\"})",
    "description": "A Crunchy pgBackRest backup Job in ${NAMESPACE} has a failed attempt and hasn't completed. It may still be retrying, and the alert resolves if a retry succeeds. Check the Job: oc -n ${NAMESPACE} get job <job>. If it shows Failed, see docs/crunchy-postgres-backup-and-restore/check-backups-repo1.md (or repo2), then delete the Job to clear the alert: oc -n ${NAMESPACE} delete job <job>"
  },
  {
    "name": "${NAME_PREFIX}No full backup in 26 hours",
    "severity": "high",
    "duration": 600,
    "query": "time() - max by (kube_cronjob_name) (kube_job_status_completion_time{kube_namespace_name=\"${NAMESPACE}\", kube_cronjob_name=~\".+-repo[12]-full\"}) > 93600",
    "description": "No successful full pgBackRest backup in 26 hours for this repo in ${NAMESPACE} (full backups run daily at 08:00 UTC for repo1 and 09:00 UTC for repo2). See docs/crunchy-postgres-backup-and-restore/check-backups-repo1.md or check-backups-repo2.md."
  },
  {
    "name": "${NAME_PREFIX}Storage over 80% full",
    "severity": "medium",
    "duration": 600,
    "query": "max by (persistentvolumeclaim) (kubelet_volume_stats_used_bytes{kube_namespace_name=\"${NAMESPACE}\"} / kubelet_volume_stats_capacity_bytes{kube_namespace_name=\"${NAMESPACE}\"}) > 0.8",
    "description": "A storage volume (PVC) in ${NAMESPACE} is over 80% full. For crunchy-postgres-repo1, increase pgBackRest.repos.volume.storage or lower retention in infrastructure/helm/crunchy-postgres/values-prod.yaml. For a pgdata volume, increase instances.dataVolumeClaimSpec.storage. Also check that WAL archiving works (pgbackrest check), because failed archiving fills pgdata."
  },
  {
    "name": "${NAME_PREFIX}No incremental backup in 9 hours",
    "severity": "medium",
    "duration": 600,
    "query": "time() - max by (kube_cronjob_name) (kube_job_status_completion_time{kube_namespace_name=\"${NAMESPACE}\", kube_cronjob_name=~\".+-repo[12]-incr\"}) > 32400",
    "description": "No successful incremental pgBackRest backup in 9 hours for this repo in ${NAMESPACE} (incrementals run at 00, 04, 12, 16 and 20 UTC for repo1 and an hour later for repo2, so the longest normal gap is 8 hours). See docs/crunchy-postgres-backup-and-restore/check-backups-repo1.md or check-backups-repo2.md."
  },
  {
    "name": "${NAME_PREFIX}Backup history missing",
    "severity": "high",
    "duration": 3600,
    "query": "absent(kube_job_status_completion_time{kube_namespace_name=\"${NAMESPACE}\", kube_cronjob_name=\"crunchy-postgres-repo1-full\"}) or absent(kube_job_status_completion_time{kube_namespace_name=\"${NAMESPACE}\", kube_cronjob_name=\"crunchy-postgres-repo2-full\"}) or absent(kube_job_status_completion_time{kube_namespace_name=\"${NAMESPACE}\", kube_cronjob_name=\"crunchy-postgres-repo1-incr\"}) or absent(kube_job_status_completion_time{kube_namespace_name=\"${NAMESPACE}\", kube_cronjob_name=\"crunchy-postgres-repo2-incr\"})",
    "description": "Sysdig has no record of a successful backup for one of the pgBackRest CronJobs in ${NAMESPACE}, so the \"No full backup\" or \"No incremental backup\" alert can't fire for it. First check the backups: oc -n ${NAMESPACE} get cronjobs,jobs | grep repo. If a CronJob is missing or suspended, fix it. If each repo has a successful full Job from the last 26 hours and a successful incremental Job from the last 9 hours (check when each Job completed: oc -n ${NAMESPACE} get jobs -o custom-columns=JOB:.metadata.name,COMPLETED:.status.completionTime | grep repo. Failed Jobs have no completion time. AGE counts from when a Job was created, so don't use it), the backups are fine and Sysdig has stopped collecting kube_job metrics: check the query in Explore. Otherwise treat it as a backup failure: see docs/crunchy-postgres-backup-and-restore/check-backups-repo1.md or check-backups-repo2.md. After a new install this fires until the first full and incremental backups have run."
  },
  {
    "name": "${NAME_PREFIX}Postgres pod not ready",
    "severity": "high",
    "duration": 900,
    "query": "(sum(kube_pod_status_ready{kube_namespace_name=\"${NAMESPACE}\", kube_pod_name=~\"crunchy-postgres-ha-.*\", condition=\"true\"}) or vector(0)) < ${POSTGRES_PODS}",
    "description": "Fewer than ${POSTGRES_PODS} Crunchy Postgres pods are ready in ${NAMESPACE}. The site may still work on the remaining pods, but the cluster has less redundancy. Check: oc -n ${NAMESPACE} get pods -l postgres-operator.crunchydata.com/cluster=crunchy-postgres"
  }
]
EOF
  name=$(jq -r '.name' <<<"$alert")
  if grep -qxF "$name" <<<"$existing"; then
    echo "Alert '$name' exists, skipped"
    continue
  fi
  body=$(jq --argjson c "$channel_id" \
    '{alert: {name, description, severity, type: "PROMETHEUS", group: "default", enabled: true,
      durationSec: .duration, config: {query, duration},
      notificationChannelConfigList: [{channelId: $c, type: "EMAIL", enabled: true,
        overrideOptions: {notifyOnAcknowledge: true, notifyOnResolve: true, reNotifyEverySec: 86400}}],
      links: []}}' <<<"$alert")
  if [ -n "$DRY_RUN" ]; then
    echo "$body"
  else
    id=$(api -X POST "$API/api/v2/alerts" -d "$body" | jq -r '.alert.id')
    echo "Created alert '$name' ($id)"
  fi
done
