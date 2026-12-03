# Crunchy Postgres Installation

## Prerequisites

- Install the tools listed in [Prerequisites](../PREREQUISITES.md)

## Installing

### Dev

```sh
# dev:
helm -n c1643c-dev install crunchy . -f values-dev.yaml

# alpha dev:
helm -n c1643c-dev install crunchy-alpha . -f values-alpha-dev.yaml
```

### Test

```sh
# test
helm -n c1643c-test install crunchy . -f values-test.yaml

# alpha test:
helm -n c1643c-test install crunchy-alpha . -f values-alpha-test.yaml
```

### Prod

```sh
helm -n c1643c-prod install crunchy . -f values-prod.yaml
```

### Create a network policy

The crunchy pods need a network policy that allows them to talk to each other. The policy below works, but something more secure might be possible.

```sh
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: allow-same-namespace
spec:
  podSelector: {}
  ingress:
    - from:
        - podSelector: {}
  policyTypes:
    - Ingress
```

### Alpha-dev / Alpha-test

Alpha environments share the crunchy-postgres infrastructure with the main environments.

## S3 backup secret

Test and prod also back up to S3 object storage (`pgBackRest.s3.enabled`). The S3 credentials are in the `s3-pgbackrest` secret, which the Crunchy operator reads. The operator can't read from Vault, so the secret is created once by running the commands below, which copy the values from Vault. `createS3Secret` is `false` in the values files, so Helm never creates this secret.

The credentials are stored in Vault as `S3_ACCESS_KEY_ID` and `S3_ACCESS_SECRET`, at `<environment>/s3-pgbackrest` (see the [Vault layout](../deployment/README.md#vault-layout)). The bucket and endpoint are in the values files.

Log in to Vault (see [Log in to Vault](../deployment/README.md#log-in-to-vault)), then create or update the secret. Run the command again whenever the values change in Vault.

### Test

```sh
(
  KEY_ID=$(vault kv get -mount=c1643c-nonprod -field=S3_ACCESS_KEY_ID test/s3-pgbackrest) || exit 1
  KEY_SECRET=$(vault kv get -mount=c1643c-nonprod -field=S3_ACCESS_SECRET test/s3-pgbackrest) || exit 1
  if [ -z "$KEY_ID" ] || [ -z "$KEY_SECRET" ]; then
    echo "Empty value from Vault; s3-pgbackrest not changed" >&2
    exit 1
  fi

  oc -n c1643c-test create secret generic s3-pgbackrest \
    --from-file=s3.conf=<(printf '[global]\nrepo2-s3-key=%s\nrepo2-s3-key-secret=%s\n' \
      "$KEY_ID" "$KEY_SECRET") \
    --dry-run=client -o yaml | oc apply -f -
)
```

### Prod

```sh
(
  KEY_ID=$(vault kv get -mount=c1643c-prod -field=S3_ACCESS_KEY_ID prod/s3-pgbackrest) || exit 1
  KEY_SECRET=$(vault kv get -mount=c1643c-prod -field=S3_ACCESS_SECRET prod/s3-pgbackrest) || exit 1
  if [ -z "$KEY_ID" ] || [ -z "$KEY_SECRET" ]; then
    echo "Empty value from Vault; s3-pgbackrest not changed" >&2
    exit 1
  fi

  oc -n c1643c-prod create secret generic s3-pgbackrest \
    --from-file=s3.conf=<(printf '[global]\nrepo2-s3-key=%s\nrepo2-s3-key-secret=%s\n' \
      "$KEY_ID" "$KEY_SECRET") \
    --dry-run=client -o yaml | oc apply -f -
)
```

Each command runs in a subshell, so if a Vault read fails or returns an empty value, it stops without changing the existing secret.

## Upgrading

### Dev

```sh
# dev:
helm -n c1643c-dev upgrade crunchy . -f values-dev.yaml

# alpha-dev:
helm -n c1643c-dev upgrade crunchy-alpha . -f values-alpha-dev.yaml
```

### Test

```sh
# test:
helm -n c1643c-test upgrade crunchy . -f values-test.yaml

# alpha-test:
helm -n c1643c-test upgrade crunchy-alpha . -f values-alpha-test.yaml
```

### Prod

```sh
helm -n c1643c-prod upgrade crunchy . -f values-prod.yaml
```

## Teardown

> [!CAUTION]
> `uninstall` deletes the database cluster and all its data.
>
> There are deliberately no copy-and-paste commands here. Type the command yourself, using the namespace and release from the table:
>
> `helm -n <namespace> uninstall <release>`

| Environment | Namespace     | Release         |
| ----------- | ------------- | --------------- |
| Dev         | `c1643c-dev`  | `crunchy`       |
| Alpha-Dev   | `c1643c-dev`  | `crunchy-alpha` |
| Test        | `c1643c-test` | `crunchy`       |
| Alpha-Test  | `c1643c-test` | `crunchy-alpha` |

Prod is intentionally omitted.

---

# Crunchy Postgres chart

A chart to provision a [Crunchy Postgres](https://www.crunchydata.com/) cluster.

## Configuration

### Crunchy Options

| Parameter          | Description            | Default            |
| ------------------ | ---------------------- | ------------------ |
| `fullnameOverride` | Override release name  | `crunchy-postgres` |
| `crunchyImage`     | Crunchy Postgres image |                    |
| `postgresVersion`  | Postgres version       | `15`               |

---

### Instances

| Parameter                                   | Description                    | Default                  |
| ------------------------------------------- | ------------------------------ | ------------------------ |
| `instances.name`                            | Instance name                  | `ha` (high availability) |
| `instances.replicas`                        | Number of replicas             | `2`                      |
| `instances.dataVolumeClaimSpec.storage`     | Amount of storage for each PVC | `480Mi`                  |
| `instances.requests.cpu`                    | CPU requests                   | `1m`                     |
| `instances.requests.memory`                 | Memory requests                | `256Mi`                  |
| `instances.limits.cpu`                      | CPU limits                     | `100m`                   |
| `instances.limits.memory`                   | Memory limits                  | `512Mi`                  |
| `instances.replicaCertCopy.requests.cpu`    | replicaCertCopy CPU requests   | `1m`                     |
| `instances.replicaCertCopy.requests.memory` | replicaCertCopyMemory requests | `32Mi`                   |
| `instances.replicaCertCopy.limits.cpu`      | replicaCertCopyCPU limits      | `50m`                    |
| `instances.replicaCertCopy.limits.memory`   | replicaCertCopy Memory limits  | `64Mi`                   |

---

### pgBackRest - Reliable PostgreSQL Backup & Restore

[pgBackRest site](https://pgbackrest.org/)
[Crunchy pgBackRest docs](https://access.crunchydata.com/documentation/pgbackrest/latest/)

| Parameter                                            | Description                                                                                                                                  | Default                |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- |
| `pgBackRest.image`                                   | Crunchy pgBackRest                                                                                                                           |                        |
| `pgBackRest.retention`                               | Number of backups/days to keep depending on retentionFullType                                                                                | `2`                    |
| `pgBackRest.retentionFullType`                       | Either 'count' or 'time'                                                                                                                     | `count`                |
| `pgBackRest.repos.schedules.full`                    | Full backup schedule                                                                                                                         | `0 8 * * *`            |
| `pgBackRest.repos.schedules.incremental`             | Incremental backup schedule                                                                                                                  | `0 0,4,12,16,20 * * *` |
| `pgBackRest.repos.schedules.volume.accessModes`      | Access modes                                                                                                                                 | `ReadWriteOnce`        |
| `pgBackRest.repos.schedules.volume.storage`          | Access modes                                                                                                                                 | `64Mi`                 |
| `pgBackRest.repos.schedules.volume.storageClassName` | Storage class name modes                                                                                                                     | `netapp-file-backup`   |
| `pgBackRest.repoHost.requests.cpu`                   | CPU requests                                                                                                                                 | `1m`                   |
| `pgBackRest.repoHost.requests.memory`                | Memory requests                                                                                                                              | `64Mi`                 |
| `pgBackRest.repoHost.limits.cpu`                     | CPU limits                                                                                                                                   | `50m`                  |
| `pgBackRest.repoHost.limits.memory`                  | Memory limits                                                                                                                                | `128Mi`                |
| `pgBackRest.sidecars.requests.cpu`                   | sidecars CPU requests                                                                                                                        | `1m`                   |
| `pgBackRest.sidecars.requests.memory`                | sidecars Memory requests                                                                                                                     | `64Mi`                 |
| `pgBackRest.sidecars.limits.cpu`                     | sidecars CPU limits                                                                                                                          | `50m`                  |
| `pgBackRest.sidecars.limits.memory`                  | sidecars Memory limits                                                                                                                       | `128Mi`                |
| `pgBackRest.s3.enabled`                              | Enables the s3 repo backups                                                                                                                  | `false`                |
| `pgBackRest.s3.createS3Secret`                       | Creates the s3 secret based on key and keySecret (`false` in test and prod; see [S3 backup secret](#s3-backup-secret))                       | `true`                 |
| `pgBackRest.s3.s3Secret`                             | The secret name to be created or read from                                                                                                   | `s3-pgbackrest`        |
| `pgBackRest.s3.s3Path`                               | The path inside the bucket where the backups will be saved to, set it to `/` to use the root of the bucket.                                  | `/dbbackup`            |
| `pgBackRest.s3.s3UriStyle`                           | Style of URL to use for S3 communication. [More Info](https://pgbackrest.org/configuration.html#section-repository/option-repo-s3-uri-style) | `path`                 |
| `pgBackRest.s3.bucket`                               | The bucket to use for backups                                                                                                                | `bucketName`           |
| `pgBackRest.s3.endpoint`                             | The endpoint to use, for example s3.ca-central-1.amazonaws.com                                                                               | `endpointName`         |
| `pgBackRest.s3.region`                               | The region to use, not necessary if your S3 system does not specify one                                                                      | `ca-central-1`         |
| `pgBackRest.s3.key`                                  | The key to use to access the bucket. MUST BE KEPT SECRET                                                                                     | `s3KeyValue`           |
| `pgBackRest.s3.keySecret`                            | The key secret for the key set above. MUST BE KEPT SECRET                                                                                    | `s3SecretValue`        |

---

### Patroni

[Patroni docs](https://patroni.readthedocs.io/en/latest/)
[Crunchy Patroni docs](https://access.crunchydata.com/documentation/patroni/latest/)

| Parameter                                   | Description                                                         | Default                           |
| ------------------------------------------- | ------------------------------------------------------------------- | --------------------------------- |
| `patroni.postgresql.pg_hba`                 | pg_hba permissions                                                  | `"host all all 0.0.0.0/0 md5"`    |
| `crunchyImage`                              | Crunchy Postgres image                                              | `...crunchy-postgres:ubi8-14.7-0` |
| `patroni.parameters.shared_buffers`         | The number of shared memory buffers used by the server              | `16MB`                            |
| `patroni.parameters.wal_buffers`            | The number of disk-page buffers in shared memory for WAL            | `64KB`                            |
| `patroni.parameters.min_wal_size`           | The minimum size to shrink the WAL to                               | `32MB`                            |
| `patroni.parameters.max_wal_size`           | Sets the WAL size that triggers a checkpoint                        | `64MB`                            |
| `patroni.parameters.max_slot_wal_keep_size` | Sets the maximum WAL size that can be reserved by replication slots | `128MB`                           |

---

### pgBouncer

A lightweight connection pooler for PostgreSQL

[pgBouncer site](https://www.pgbouncer.org/)
[Crunchy Postgres pgBouncer docs](https://access.crunchydata.com/documentation/pgbouncer/latest/)

| Parameter                         | Description             | Default |
| --------------------------------- | ----------------------- | ------- |
| `proxy.pgBouncer.image`           | Crunchy pgBouncer image |         |
| `proxy.pgBouncer.replicas`        | Number of replicas      | `2`     |
| `proxy.pgBouncer.requests.cpu`    | CPU requests            | `1m`    |
| `proxy.pgBouncer.requests.memory` | Memory requests         | `64Mi`  |
| `proxy.pgBouncer.limits.cpu`      | CPU limits              | `50m`   |
| `proxy.pgBouncer.limits.memory`   | Memory limits           | `128Mi` |

---

## PG Monitor

[Crunchy Postgres PG Monitor docs](https://access.crunchydata.com/documentation/pgmonitor/latest/)

| Parameter                            | Description                                    | Default |
| ------------------------------------ | ---------------------------------------------- | ------- |
| `pgmonitor.enabled`                  | Enable PG Monitor (currently only PG exporter) | `false` |
| `pgmonitor.exporter.requests.cpu`    | PG Monitor CPU requests                        | `1m`    |
| `pgmonitor.exporter.requests.memory` | PG Monitor Memory requests                     | `64Mi`  |
| `pgmonitor.exporter.limits.cpu`      | PG Monitor CPU limits                          | `50m`   |
| `pgmonitor.exporter.limits.memory`   | PG Monitor Memory limits                       | `128Mi` |

#### Postgres Exporter

A [Prometheus](https://prometheus.io/) exporter for PostgreSQL

[Postgres Exporter](https://github.com/prometheus-community/postgres_exporter)

| Parameter                            | Description               | Default |
| ------------------------------------ | ------------------------- | ------- |
| `pgmonitor.exporter.image`           | Crunchy PG Exporter image |         |
| `pgmonitor.exporter.requests.cpu`    | CPU requests              | `1m`    |
| `pgmonitor.exporter.requests.memory` | Memory requests           | `64Mi`  |
| `pgmonitor.exporter.limits.cpu`      | CPU limits                | `50m`   |
| `pgmonitor.exporterr.limits.memory`  | Memory limits             | `128Mi` |

---
