# sheets-cdc-sync

A NestJS service skeleton: a RabbitMQ subscriber, an outbox publisher, Postgres-queue
workers, a seed job and a resync job — one image, one process per runtime. It carries the full
infrastructure (config validation, Prisma, `@didactika/prisma-entity`, ResilientMQ inbox/outbox, process
queue, retention, mail) and one `example` capability that exercises every layer. Replace the example
with your domain.

## The one idea

> Every write that promises work queues that work **in the same transaction**,
> and only the workers call the network.

So a row never exists without the processing it promises, an event handler
never waits on a remote system, and announcing something is a row in the outbox
that the publisher sends afterwards.

There is no HTTP API. Every process is a consumer, a publisher, a worker or a
one-shot job.

## How it fits together

```
upstream service ── example_created ──► subscriber ──► example table ──► process_queue
                                                                            │
                                                     example worker ◄───────┘
                                                        │        │
                                                       mail    outbox ──► publisher ──► example_processed
```

## Tech stack

- Node.js ≥ 20.19, TypeScript, NestJS (application contexts, no HTTP adapter)
- PostgreSQL, Prisma, `@didactika/prisma-entity`
- RabbitMQ through `@resilientmq/core`, with `@resilientmq/prisma-connector`
  for the inbox and the transactional outbox
- Zod, Vitest, Handlebars + Nodemailer

## Runtimes

One image, one process per entry point. Each process loads only its own
modules and validates only the environment it reads.

| Runtime | Entry point | Run locally | What it does |
|---|---|---|---|
| `subscriber` | `src/main.subscriber.ts` | `npm run dev:subscriber` | Consumes the upstream publishers, applies to the business tables, queues follow-up work. |
| `publisher` | `src/main.publisher.ts` | `npm run dev:publisher` | Empties the outbox onto RabbitMQ. **One replica.** |
| `example` | `src/main.worker.ts` | `WORKER_TYPE=example npm run dev:worker` | Runs the example processors, mails, sweeps retention. |
| `seed` | `src/main.seed.ts` | `npm run dev:seed` | Registers the examples every deployment needs. Idempotent. |
| `resync` | `src/main.resync.ts` | `npm run dev:resync` | Queues work again, by hand. See [Resynchronising by hand](#resynchronising-by-hand). |

- **Without the publisher**, everything is recorded and nobody downstream is told.
- **Without the example worker**, `process_queue` fills with `PENDING` rows and nothing is processed.

## What each worker runs

Each worker declares one `routes` table — process type → runner → concurrency —
in its own file, and that table is the whole statement of what it does. The full
detail, who queues each type and the row lifecycle are in
[docs/processes.md](docs/processes.md).

| `WORKER_TYPE` | Loop | Process types |
|---|---|---|
| `example` | `ExampleWorker` | `EXAMPLE_PROCESS` |
| `example` | `RetentionWorker` | `RETENTION_CLEANUP` |

Retention rides with the example worker, and its `RETENTION_*` variables live in
that worker's schema (`src/config/schemas/example.schema.ts`).

## Events

Full contract: [docs/asyncapi.yaml](docs/asyncapi.yaml).

### Consumed

| Type | From | What it does |
|---|---|---|
| `my-org.upstream-service.example_created` (`EXAMPLE_CREATED_TYPE`) | upstream service | Upserts the example, guarded by `fired_at` against stale redelivery, and queues `EXAMPLE_PROCESS` in the same transaction. |

### Published

One event, `<RABBITMQ_PUBLISH_APP_ID>.example_processed`, on the
`RABBITMQ_PUBLISH_EXCHANGE` fanout exchange, written to the outbox by
`ExampleProcessedAnnouncer` in the transaction that marks the example processed.

## Registering the examples

`npm run seed` runs `ExampleRegistrationService` (`src/modules/example/example-registration.service.ts`):
every default example that is missing is written together with its first
`EXAMPLE_PROCESS` in one transaction. Re-running it is idempotent. A secret
taken from the environment is encrypted with `SECURITY_CRYPTO_KEY` (`CryptoUtils`).

## Resynchronising by hand

`main.resync.ts` queues `EXAMPLE_PROCESS` again for `RESYNC_EXAMPLE_UUIDS` (`all` or comma-separated
uuids), with `RESYNC_REASON` and `RESYNC_REQUESTED_BY` written on every row. Queueing is idempotent, so
running it twice queues nothing new while the first run's work is waiting. In Kubernetes:
`etc/kubernetes/job.resync.yaml`.

## Configuration

Every variable the code reads is in [.env.example](.env.example), grouped by the
runtime that reads it, with the ones that have no default marked. Validation is
per runtime (`src/config/schemas/runtime/runtime.schema.ts`): a process refuses
to start if a variable its own code reads is missing or malformed.

## Quick start

Requires Node 20.19+ and Docker. The shared infrastructure (Postgres, RabbitMQ)
comes up once for the whole workspace, and this compose joins its external
`shared-dev-network` (`shared-postgres`, `shared-rabbitmq`):

```powershell
docker compose -f ..\..\infra\docker-compose.yml up -d
docker exec shared-postgres psql -U postgres -c 'CREATE DATABASE "sheets-cdc-sync";'
docker exec shared-postgres psql -U postgres -c 'CREATE DATABASE "sheets-cdc-sync-test";'
```

With Compose (every process plus its migrations):

```powershell
cp .env.example .env            # then set SECURITY_CRYPTO_KEY
docker compose up --build
docker compose run --rm seed
```

Without Compose (from the host set `DB_HOST=localhost` and `RABBITMQ_HOST=localhost`):

```powershell
npm install
npm run prisma:migrate
npm run dev:seed
npm run dev:subscriber          # and each other runtime in its own terminal
```

Production: `npm run build`, then `node dist/main.<runtime>.js`. Kubernetes
templates, CI and secret-encryption scripts live in `etc/` (placeholders in
`{BRACES}` are filled by `etc/ci-cd/deploy.kubectl.sh`).

## Database

| Group | Tables | Notes |
|---|---|---|
| Business | `example` | Replace with your domain. |
| Operations | `process_queue`, `webservice_log`, `resilientmq_*` | Shared shapes across services; see the workspace conventions. |
| Sheet sync | `asign`, `fp092`, `sync_log` | One JSON-backed row per sheet record; see `src/modules/sync/README.md`. |
| Sheet sync (normalized) | `area`, `role`, `teacher`, `cai_caa`, `course`, `course_coordinator`, `course_coordinator_role` | Shared lookups; CAI/CAA roles stay in `role`, coordinator roles in `course_coordinator_role`. No Cartesian bridge tables. |

## Testing

```powershell
npm run typecheck               # source and tests
npm test                        # everything
npm run test:unit               # no database needed
npm run test:integration
```

Integration tests run against `sheets-cdc-sync-test` (or `TEST_DATABASE_URL`),
applying the real migrations and emptying every table between cases — never
point them at a shared database.

## Layout

```
src/
├── main.<runtime>.ts   # one entry point per runtime
├── app.module.ts       # modules loaded per runtime
├── runtime/            # how every entry point starts and dies
├── config/             # one zod schema per group of variables, and which runtime reads which
├── database/           # Prisma schema, migrations, client
├── mails/templates/    # Handlebars templates
├── modules/
│   ├── events/         # subscriptions and handlers (subscriber)
│   ├── example/        # entity, service, registration (seed), processor, worker
│   ├── http/           # JsonSourceReader for remote JSON sources (SourceRefusal, SourceSilence)
│   ├── outbox/         # example_processed announcements and the publisher
│   ├── mail/           # the example notice
│   ├── queue/          # process_queue, BaseWorker, RoutedWorker, worker registry
│   ├── retention/      # retention worker and sweeps
│   ├── resync/         # manual resync
│   ├── sync/           # Google Sheets sync (service account); see src/modules/sync/README.md
│   ├── observability/  # webservice_log
│   └── resilientmq/    # inbox/outbox stores (EventStores, UnroutablePublications)
├── shared/utils/
└── types/              # interfaces and types, by module
docs/                   # asyncapi.yaml, processes.md
etc/                    # CI/CD and Kubernetes manifests
```

## Recipes

### Add a new module (capability)

1. **Model** — `src/database/prisma/schemas/<capability>/<name>.prisma` (`@@map` snake_case table,
   `@map` snake_case columns, `createdAt`/`updatedAt` as `Timestamptz(3)`). Run
   `npm run prisma:migrate -- --name <what_changed>` to create the migration.
2. **Interface** — `src/types/<capability>/entities/<name>.interface.ts` (`I<Name>`); other types in
   `src/types/<capability>/<name>.types.ts`. Never a `types/` folder inside `modules/`.
3. **Entity** — `src/modules/<capability>/entities/<name>.entity.ts`, default export, copy
   `example.entity.ts` (`static override get model()`, `@Property()` per writable column).
4. **Service** — `<name>.service.ts`, `@Injectable()`, named export, one responsibility; writes that go
   together in `runTransaction`. Errors that change caller behaviour in `errors/<name>.error.ts`.
5. **Module** — `<capability>.module.ts`: `imports` only other modules, `exports` what others may use.
   Split worker-only providers into a `<capability>-processing.module.ts` so lighter runtimes don't
   build them.
6. **Wire** — add the module to the right runtime(s) in `app.module.ts` (`modules` map and `EVERYTHING`).
7. **Tests** — `tests/unit/<capability>/*.spec.ts` and `tests/integration/<capability>/*.spec.ts`
   (use `TestApplicationHelper.start()`, `reset()` in `beforeEach`).

### Add a new event (consumed) and processor

1. **Type** — add the event type variable to `RabbitMqEnvironmentSchema` (e.g. `FOO_CHANGED_TYPE`), the
   interface in `types/config/environment.types.ts`, `.env.example` and `etc/.../configmap.rabbitmq.yaml`.
   If it comes from a new exchange, add `RABBITMQ_CONSUME_EXCHANGE_*_<n>`.
2. **Source** — a getter on `sources/upstream.event-source.ts` (or a new `<publisher>.event-source.ts`).
3. **Payload** — interface in `types/events/event.types.ts`; a `readFooChanged()` method in
   `PublishedEventReader` that throws `MalformedEventError` for anything missing.
4. **Handler** — `handlers/foo-changed.event-handler.ts`: read, call one service method, nothing remote.
   Register it in `EventsModule.providers` and add one entry to `EventSubscriptionRegistry.build()`.
5. **Process type** — add `FOO_PROCESS` to `enum ProcessType` in `schemas/operations/process-queue.prisma`
   and migrate; add `FooProcessDetails` + its `ProcessDetailsByType` entry in
   `types/queue/process-details.types.ts`; add its identity reader in `process-identity.registry.ts`
   (only fields that identify the work).
6. **Processor** — `processors/foo.processor.ts` implementing `ProcessRunner`; return an outcome for
   every expected ending; announcements via an announcer inside `runTransaction`.
7. **Worker** — add a route `[ProcessType.FOO_PROCESS]: { runner, concurrency }` to an existing
   `RoutedWorker`, or create `<name>.worker.ts` and register it in `workers.registry.ts` **and**
   `ServiceEnvironmentSchema.WORKER_KINDS` (the `worker-names` spec checks both), plus a runtime entry in
   `RuntimeSchema`, `app.module.ts`, `docker-compose.yaml` and `etc/kubernetes/deployment.<name>.worker.yaml`.
8. **Published event** (optional) — copy `example-processed.announcer.ts`, payload type in
   `types/events/`, export it from `OutboxModule`, document it in `docs/asyncapi.yaml`.

### Add a seeder

1. Create `src/modules/<capability>/<capability>-registration.service.ts` (`@Injectable`, idempotent:
   create only what is missing, together with its first work in one `runTransaction`, and return what
   was done). Copy `example-registration.service.ts`.
2. Export it from the capability module and make sure that module is in the `seed` entry of
   `app.module.ts`.
3. Call it from `main.seed.ts` and log each registration. Set `process.exitCode = 1` for a registration
   that must fail the deployment.
4. If it stores a secret from the environment, encrypt it with `CryptoUtils` (`SECURITY_CRYPTO_KEY`).

### Add a config key

1. Declare it in the section schema `src/config/schemas/<section>.schema.ts` (`UPPER_SNAKE_CASE`,
   prefixed by the section, Zod validator with a default, TSDoc saying why the default is what it is).
   A new concern gets a new `<Section>EnvironmentSchema` file; what only one worker reads (its claim
   sizes, its retention) goes in that worker's schema, as `RETENTION_*` does in `example.schema.ts`.
2. Add the section to the runtimes that read it in `config/schemas/runtime/runtime.schema.ts`
   (`SECTIONS`, and `ALL_SECTIONS` unless only a job sets it).
3. Add the field to `src/types/config/environment.types.ts` (and the section to `Environment`).
4. Read it with `config.getOrThrow<T>("KEY")`. `process.env` only where Nest is not running yet, or
   for `DB_CONNECTION_LIMIT` as `EventSubscriberService` does.
5. Add it to `.env.example`, the configmap or secret in `etc/kubernetes/`, and a case to
   `tests/unit/config/environment.validator.spec.ts` if it has parsing rules.

## Related

- Shared infrastructure: [`../../infra`](../../infra)
