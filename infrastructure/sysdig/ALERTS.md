# Sysdig Alerts

Alerts on pgBackRest backups and storage for the prod Crunchy Postgres cluster (CMS-2114). The alerts are created by [create-alerts.sh](./create-alerts.sh), which holds each alert's query, duration, severity and description. The notification channel is created by hand, because the Sysdig API refuses to create channels.

## Where

- Sysdig Monitor: https://app.sysdigcloud.com (region US East)
- Log in with OpenID, company `BCDevOps`, integration name blank
- Switch the current team to `c1643c-team` before creating anything

## Notification channel

Settings → Notification Channels → Add Notification Channel → **Email**

| Setting               | Value                                              |
| --------------------- | -------------------------------------------------- |
| Name                  | `bcparks.ca alerts` (the script finds it by name) |
| Recipients            | The team members listed in `sysdig-team.yaml`      |
| Enabled               | On                                                 |
| Notify when resolved  | On                                                 |
| Shared with all teams | Off                                                |

Being in the Sysdig team doesn't send anyone alert emails. Only the channel's recipients get them. When you change the team in `sysdig-team.yaml`, edit the channel's recipients to match.

## Creating the alerts

1. In Sysdig, with `c1643c-team` as the current team, open the user menu (bottom left) → **Settings** → **User Profile** and copy the **Sysdig Monitor API Token**. The token belongs to the current team.
2. Store it in your terminal without echoing it or saving it to history:
   ```sh
   read -s SYSDIG_TOKEN && export SYSDIG_TOKEN
   ```
3. From this folder, check what will be sent, then create the alerts:
   ```sh
   DRY_RUN=1 ./create-alerts.sh
   ./create-alerts.sh
   ```

The script stops if the token isn't for `c1643c-team`, and skips any alert whose name already exists. To change an existing alert, edit it in the UI, or delete it and re-run the script.

## Alerts

| Alert | Duration | Severity |
| ----- | -------- | -------- |
| pgBackRest backup Job failed | 10m | High |
| No full backup in 26 hours | 10m | High |
| Storage over 80% full | 10m | Medium |
| No incremental backup in 9 hours | 10m | Medium |
| Backup history missing | 1h | High |
| Postgres pod not ready | 15m | High |

Every alert uses the `bcparks.ca alerts` channel, notifies when resolved and when acknowledged, and re-notifies every day while unresolved.

bcparks.ca (`c1643c`) and the staff portal (`a7dd13`) use the same alerts. The settings at the top of `create-alerts.sh` are the only differences: the team, channel and namespace, a `Staff Portal: ` prefix on the staff portal's alert names so the emails can be told apart, and the number of Postgres pods (3 for bcparks.ca, 2 for the staff portal).

## Notes

- repo1 (PVC) runs full backups daily at `0 8 * * *` and incrementals at `0 0,4,12,16,20 * * *`, skipping 08:00. repo2 (S3) runs an hour later: full at `0 9 * * *` and incrementals at `0 1,5,13,17,21 * * *`, skipping 09:00. For each repo, the longest normal gap between incrementals is 8 hours.
- "pgBackRest backup Job failed" fires when a Job has a failed attempt and hasn't completed. A backup Job retries up to 6 times, and on OpenShift Silver the first attempt often fails on DNS. In Sysdig, `kube_job_failed` counts failed attempts (pods), not failed Jobs, so a Job that failed once and then succeeded still has `kube_job_failed` = 1. The query drops any Job that has a `kube_job_status_completion_time`, which is only set when a Job succeeds.
- "pgBackRest backup Job failed" can also match a Job that is still retrying, so check the Job's status before deleting it. The alert resolves when a retry succeeds. For a Job that failed for good, it keeps firing until the Job is deleted or ages out.
- "Storage over 80% full" covers every PVC in the namespace that Sysdig gets usage metrics for. A PVC that isn't mounted by a running pod has no metrics and isn't checked. To see which PVCs are covered, run the query in Explore without `> 0.8`.
- Not covered: WAL archive failures, the S3 (repo2) bucket quota, and a leftover restore section in the cluster spec.
- To check a query, run it in Explore without its threshold (`> …` or `< …`) and confirm it returns the expected rows.
- To test the email, leave the real alerts alone and create a temporary alert named "TEST: storage" on the same channel, scoped to one PVC with a threshold below its current usage, such as `kubelet_volume_stats_used_bytes{kube_namespace_name="<namespace>", persistentvolumeclaim="crunchy-postgres-repo1"} / kubelet_volume_stats_capacity_bytes{kube_namespace_name="<namespace>", persistentvolumeclaim="crunchy-postgres-repo1"} > 0.01`. The email arrives after about 10–15 minutes; delete the alert to get the resolved email.
