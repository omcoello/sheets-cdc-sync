import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import { PrismaClient } from "@prisma/client";
import { configurePrisma } from "@didactika/prisma-entity";

/**
 * What Prisma hands a `warn`/`error` log listener.
 *
 * Not exported by `@prisma/client` under this version, despite being the exact
 * shape `$on("warn" | "error", ...)` calls back with.
 */
interface PrismaLogEvent {
    timestamp: Date;
    message: string;
    target: string;
}

/** How many times startup tries to reach the database before giving up. */
const CONNECTION_ATTEMPTS = 5;

/** How long to wait after the first failed attempt, doubling from there. */
const FIRST_RETRY_DELAY_MS = 500;

/** How long an interactive transaction may wait for a pooled connection. */
const DEFAULT_TRANSACTION_MAX_WAIT_MS = 30_000;

/**
 * How long an interactive transaction may run.
 *
 * Prisma's own default is five seconds, which a batch of writes does not always
 * fit in: a transaction that writes rows and queues the work they promise has to
 * stay one transaction, because a row that exists without its work queued is
 * work that never happens.
 *
 * Five minutes, the same as the sibling services, is not a target — it is the
 * point past which something is wrong rather than merely large.
 */
const DEFAULT_TRANSACTION_TIMEOUT_MS = 300_000;

/**
 * Reads a positive integer from the environment, or falls back.
 *
 * @param value - What the environment holds, if anything.
 * @param fallback - What to use when it holds nothing usable.
 * @returns The configured value or the fallback.
 */
function positiveInteger(value: string | undefined, fallback: number): number {
    const parsed = Number(value);

    return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

/**
 * The Prisma client of the service, connected and disconnected with the
 * application context.
 *
 * Retries at startup because every process here — subscriber, publisher, seed,
 * workers — can be started by the orchestrator before the database is accepting
 * connections, and failing outright would only move the retry to the
 * orchestrator, more slowly.
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
    private readonly logger = new Logger(PrismaService.name);

    /**
     * The fields of the one query error this client is told to keep to itself.
     *
     * `@resilientmq/prisma-connector`'s `claimConsumeEvent` claims an inbox
     * lease by trying `create` first and catching exactly this failure to fall
     * back to a conditional `update` — a second delivery of a message already
     * being handled, or a redelivery racing the first attempt's own claim. The
     * connector never lets it escape; a plain `log: ["error"]` prints every
     * query error unconditionally, so it cannot tell "thrown and handled two
     * lines later" from "thrown and ignored", and printed this one on every
     * race regardless.
     *
     * Named by the fields Prisma's own message lists: `(namespace, serviceId,
     * messageId)` is the inbox and outbox stores' shared claim key, and nothing
     * else in this service is unique on that combination.
     */
    private static readonly BENIGN_ERROR_FIELDS = ["namespace", "serviceId", "messageId"];

    public constructor() {
        super({
            log: [
                { emit: "event", level: "warn" },
                { emit: "event", level: "error" },
            ],
            transactionOptions: {
                maxWait: positiveInteger(
                    process.env.DB_TRANSACTION_MAX_WAIT_MS,
                    DEFAULT_TRANSACTION_MAX_WAIT_MS,
                ),
                timeout: positiveInteger(
                    process.env.DB_TRANSACTION_TIMEOUT_MS,
                    DEFAULT_TRANSACTION_TIMEOUT_MS,
                ),
            },
        });

        configurePrisma(this);

        this.$on("warn" as never, (event: PrismaLogEvent) => this.logger.warn(event.message));
        this.$on("error" as never, (event: PrismaLogEvent) => {
            if (PrismaService.isBenignClaimRace(event.message)) return;

            this.logger.error(event.message);
        });
    }

    /**
     * Whether a query error is the inbox/outbox claim race described above.
     *
     * @param message - What Prisma reported.
     * @returns True when it is that race, and nothing else.
     */
    private static isBenignClaimRace(message: string): boolean {
        return message.includes("Unique constraint failed")
            && PrismaService.BENIGN_ERROR_FIELDS.every(
                (field) => message.includes(`\`${field}\``),
            );
    }

    /**
     * Connects before anything is asked of the database.
     *
     * @returns Resolves once connected.
     * @throws Error when the database cannot be reached after every attempt.
     */
    public async onModuleInit(): Promise<void> {
        for (let attempt = 1; attempt <= CONNECTION_ATTEMPTS; attempt++) {
            try {
                await this.$connect();

                return;
            } catch (error) {
                if (attempt === CONNECTION_ATTEMPTS) throw error;

                const delay = FIRST_RETRY_DELAY_MS * 2 ** (attempt - 1);

                this.logger.warn(
                    `Database unreachable, retrying in ${delay}ms (${attempt}/${CONNECTION_ATTEMPTS})`,
                );

                await new Promise((resolve) => setTimeout(resolve, delay));
            }
        }
    }

    /**
     * Closes the connection when the process shuts down.
     *
     * @returns Resolves once disconnected.
     */
    public async onModuleDestroy(): Promise<void> {
        await this.$disconnect();
    }
}
