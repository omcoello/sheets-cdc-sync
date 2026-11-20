import { Module } from "@nestjs/common";
import { ConfigModule } from "./config/config.module";
import { PrismaModule } from "./database/prisma.module";
import { QueueModule } from "./modules/queue/queue.module";
import { ResilientMqModule } from "./modules/resilientmq/resilientmq.module";
import { OutboxModule } from "./modules/outbox/outbox.module";
import { EventsModule } from "./modules/events/events.module";
import { MailModule } from "./modules/mail/mail.module";
import { ObservabilityModule } from "./modules/observability/observability.module";
import { RetentionModule } from "./modules/retention/retention.module";
import { ExampleModule } from "./modules/example/example.module";
import { ExampleProcessingModule } from "./modules/example/example-processing.module";
import { ResyncModule } from "./modules/resync/resync.module";
import { SyncModule } from "./modules/sync/sync.module";
import type { RuntimeName } from "./config/schemas/runtime/runtime.schema";

/**
 * The modules each process loads, named by what that process is for.
 *
 * Only the roots are listed: a module brings in what it imports, so the
 * subscriber gets the queue and the example capability through `EventsModule`
 * without saying so here. What matters is what is *left out* — a subscriber
 * that never constructs a mailer, a worker that never opens a connection to the
 * broker — because a client built at startup is a connection, a credential and
 * a failure mode belonging to a process that has no use for it.
 *
 * Retention rides with the example worker: one loop of its own, not one process
 * of its own. See `workers.registry.ts`.
 */
const modules = {
    publisher: [OutboxModule],
    seed: [ExampleModule],
    resync: [ResyncModule],
    subscriber: [EventsModule],
    example: [ExampleProcessingModule, RetentionModule],
    sync: [SyncModule],
} satisfies Record<RuntimeName, unknown[]>;

/**
 * Every module there is, for the process that has not said which one it is.
 *
 * That is the test process, and it is deliberate: one run exercises every
 * runtime, so it needs the whole container rather than a guess at which parts
 * a given test wants.
 */
const EVERYTHING = [
    ResilientMqModule, QueueModule, OutboxModule, EventsModule, MailModule, ObservabilityModule,
    RetentionModule, ExampleModule, ExampleProcessingModule, ResyncModule, SyncModule,
];

/**
 * The runtime this process is. Every entry point sets it through
 * `RuntimeContext` before importing this file, so the selection happens once,
 * at import, with the name already set.
 */
const runtime = process.env.RUNTIME_NAME as RuntimeName | undefined;
const runtimeModules = runtime ? modules[runtime] : EVERYTHING;

/**
 * What every process of the service shares: its configuration and its database.
 *
 * Everything else belongs to the runtime that uses it — see {@link modules}.
 */
@Module({
    imports: [ConfigModule, PrismaModule, ...runtimeModules],
})
export class AppModule {}
