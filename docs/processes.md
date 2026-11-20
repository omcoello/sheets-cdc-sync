# Runtimes, workers and processes

One image, one process per `src/main.<name>.ts`. Each entry point names its
runtime through `RuntimeContext.create`, which loads only that runtime's modules
(`src/app.module.ts`) and validates only the environment it reads
(`src/config/schemas/runtime/runtime.schema.ts`).

| Runtime | Entry point | Replicas | What it does |
|---|---|---|---|
| `subscriber` | `main.subscriber.ts` | many | Consumes RabbitMQ, applies to the business tables, queues follow-up work. **Never calls the network.** |
| `publisher` | `main.publisher.ts` | **one** | Empties the transactional outbox onto RabbitMQ (`example_processed`). |
| `example` | `main.worker.ts`, `WORKER_TYPE=example` | many | Runs the example processors, mail, retention. |
| `seed` | `main.seed.ts` | job | Registers the examples every deployment needs and queues their first processing. |
| `resync` | `main.resync.ts` | job | Queues work again by hand. |

## Workers

A worker is a loop over `process_queue` (`src/modules/queue/base.worker.ts`).
Every worker extends `RoutedWorker` and declares **one** table, `routes`, of the
process types it runs, the runner of each and how many run at once. That table
is the whole statement of what the worker does; its TSDoc repeats it.

Replicas are safe: a row is claimed with `FOR UPDATE SKIP LOCKED`, held under a
lease that is extended while it runs, and handed back on shutdown.

### `example` — two loops in one process

| Loop | Runs | At once |
|---|---|---|
| `ExampleWorker` (`src/modules/example/example.worker.ts`) | `EXAMPLE_PROCESS` → `ExampleProcessor` | `EXAMPLE_CLAIM_SIZE` |
| `RetentionWorker` (`src/modules/retention/retention.worker.ts`) | `RETENTION_CLEANUP` → `RetentionCleanupProcessor` | 1 |

Retention rides with this worker: one loop of its own, on its own timing
(`RETENTION_SWEEP_INTERVAL_MS`), not one process of its own. Its variables live
in the worker's schema (`src/config/schemas/example.schema.ts`).

## Who queues what

| Process | Queued by |
|---|---|
| `EXAMPLE_PROCESS` | subscriber (`example_created`), `seed` (a newly registered example), `resync` (someone asked for it) |
| `RETENTION_CLEANUP` | `RetentionWorker` |

## Lifecycle of a process row

```
PENDING ──claim──► PROCESSING ──► COMPLETED
   ▲                   │ ├──────► RETRYING ──(backoff)──► claimed again
   │                   │ ├──────► FAILED            (attempts exhausted)
   │                   │ ├──────► SKIPPED           (deliberately not done; details.skippedReason)
   │                   │ ├──────► CANCELED          (superseded)
   │                   │ └──────► MISSING_INFORMATION
   └──── notYet ───────┘          (waiting costs no attempt, up to 10 waits)
```

- `dedupe_key` comes from `ProcessIdentityRegistry`: the same work queued twice
  while pending is one row.
- An expired lease (a dead replica) returns the row to `PENDING`.
- A retry or a wait comes back after an exponential backoff with full jitter,
  from 2 s up to 15 min (`RetryBackoffUtils`), and is left FAILED after
  `EXAMPLE_MAX_ATTEMPTS`.
