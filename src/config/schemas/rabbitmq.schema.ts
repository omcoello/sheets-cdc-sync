import { z } from "zod";

/**
 * The broker, named as every service of the platform names it.
 *
 * The services share a deployment and the people who configure it, so a setting
 * that means the same thing is spelled the same way in all of them, down to the
 * numbered exchanges.
 *
 * A service can be fed by several publishers, each on an exchange of its own.
 * That is what the numbered exchanges are for.
 */
export class RabbitMqEnvironmentSchema {
    /** A variable that must be a positive integer, however the environment spells it. */
    private static readonly positiveInteger = z.coerce.number().int().positive();

    /** What an exchange has to say about itself to be bound to. */
    private static readonly exchange = z.object({
        name: z.string().min(1),
        type: z.enum(["direct", "topic", "fanout", "headers"]),
        routingKey: z
            .string()
            .min(1)
            .refine((key) => !key.endsWith("."), {
                message: "ends in a dot, which is an unquoted wildcard that was read as a comment",
            }),
    });

    /**
     * A variable that is on or off, spelled as the environment spells booleans.
     *
     * @param byDefault - What it means when the environment says nothing.
     * @returns The schema of the variable.
     */
    private static flag(byDefault: "true" | "false") {
        return z.enum(["true", "false"]).default(byDefault).transform((value) => value === "true");
    }

    public static readonly shape = {
        RABBITMQ_PROTOCOL: z.enum(["amqp", "amqps"]).default("amqp"),
        RABBITMQ_HOST: z.string().min(1).default("localhost"),
        RABBITMQ_PORT: RabbitMqEnvironmentSchema.positiveInteger.default(5672),
        RABBITMQ_USERNAME: z.string().min(1).default("guest"),
        RABBITMQ_PASSWORD: z.string().min(1).default("guest"),
        RABBITMQ_VHOST: z.string().min(1).default("/"),

        RABBITMQ_CONSUME_QUEUE_NAME: z.string().min(1).default("my-org.sheets-cdc-sync"),
        /**
         * The exchanges the queue is bound to, gathered from the numbered
         * variables. Never set directly: see {@link RabbitMqEnvironmentSchema.derive}.
         */
        RABBITMQ_CONSUME_EXCHANGES: z.array(RabbitMqEnvironmentSchema.exchange).min(1),

        /**
         * Where a message goes when it failed and is worth another attempt. It
         * waits there for its time to live and comes back on its own, so a
         * failure that will pass costs nothing but a delay.
         */
        RABBITMQ_RETRY_QUEUE_NAME: z.string().min(1).default("my-org.sheets-cdc-sync-retry"),
        /**
         * Exchange that feeds the retry queue, or empty to use RabbitMQ's
         * default exchange.
         *
         * Empty is the lighter topology and the recommended one: the default
         * exchange routes to the queue whose name equals the routing key, so a
         * failed message reaches the retry queue by name and needs no exchange
         * and no binding of its own. The return leg already works this way and
         * is not configurable.
         *
         * It must be left unset rather than set to "": RabbitMQ reserves the
         * default exchange and refuses any attempt to declare it.
         */
        RABBITMQ_RETRY_EXCHANGE: z.string().default(""),
        RABBITMQ_RETRY_EXCHANGE_TYPE: z
            .enum(["direct", "topic", "fanout", "headers"])
            .default("direct"),
        RABBITMQ_RETRY_ROUTING_KEY: z
            .string()
            .min(1)
            .default("my-org.sheets-cdc-sync-retry-messages"),
        RABBITMQ_RETRY_MAX_ATTEMPTS: RabbitMqEnvironmentSchema.positiveInteger.default(3),
        RABBITMQ_RETRY_TTL_MS: RabbitMqEnvironmentSchema.positiveInteger.default(10_000),

        /**
         * Where a message goes when it has run out of attempts. It is kept
         * rather than dropped: a message nobody can apply is something to look
         * at, and a queue is where it can be looked at.
         */
        RABBITMQ_DEAD_LETTER_QUEUE_NAME: z
            .string()
            .min(1)
            .default("my-org.sheets-cdc-sync-dead-letter"),
        RABBITMQ_DEAD_LETTER_EXCHANGE: z.string().min(1).default("amq.direct"),
        RABBITMQ_DEAD_LETTER_EXCHANGE_TYPE: z
            .enum(["direct", "topic", "fanout", "headers"])
            .default("direct"),
        RABBITMQ_DEAD_LETTER_ROUTING_KEY: z
            .string()
            .min(1)
            .default("my-org.sheets-cdc-sync-dead-letter-messages"),

        /** The exchange this service publishes its own events on. */
        RABBITMQ_PUBLISH_EXCHANGE: z.string().min(1).default("my-exchange"),
        RABBITMQ_PUBLISH_EXCHANGE_TYPE: z
            .enum(["direct", "topic", "fanout", "headers"])
            .default("fanout"),
        /**
         * How often the outbox is emptied. An event is written in the same
         * transaction as the change it announces and sent afterwards, so this is
         * the delay a consumer sees and not a risk of losing anything.
         */
        RABBITMQ_PUBLISH_INTERVAL_MS: RabbitMqEnvironmentSchema.positiveInteger.default(1_000),
        /** How many waiting events are sent per pass. */
        RABBITMQ_PUBLISH_BATCH_SIZE: RabbitMqEnvironmentSchema.positiveInteger.default(500),

        /**
         * How many messages the broker hands over before waiting to be
         * answered.
         *
         * Deliberately below `DB_CONNECTION_LIMIT`. Every handler here writes,
         * so a message in flight holds a connection for most of its life: a
         * prefetch above the pool does not process more at once, it only makes
         * the extra messages wait for a connection — and that wait is counted
         * as their processing time, which is what a stuck consumer looks like.
         */
        RABBITMQ_PREFETCH: RabbitMqEnvironmentSchema.positiveInteger.default(20),
        /**
         * How long to wait before connecting again after losing the connection.
         * It is the first wait only: each further attempt backs off from it.
         */
        RABBITMQ_RECONNECT_DELAY_MS: RabbitMqEnvironmentSchema.positiveInteger.default(5_000),
        /** How far that backoff is allowed to grow. */
        RABBITMQ_RECONNECT_MAX_DELAY_MS: RabbitMqEnvironmentSchema.positiveInteger.default(30_000),
        /**
         * How long a handler may run before its abort signal fires and the
         * message is recovered for another attempt.
         */
        RABBITMQ_PROCESSING_TIMEOUT_MS: RabbitMqEnvironmentSchema.positiveInteger.default(60_000),
        /** How long a stopping process waits for messages in flight to finish. */
        RABBITMQ_SHUTDOWN_TIMEOUT_MS: RabbitMqEnvironmentSchema.positiveInteger.default(15_000),
        /**
         * Whether a message of a type nothing here handles is acknowledged and
         * dropped. Publishers put far more on their exchanges than this
         * service reads, and the rest belongs to another subscriber.
         */
        RABBITMQ_IGNORE_UNKNOWN_MESSAGES: RabbitMqEnvironmentSchema.flag("true"),

        /**
         * The type the upstream service publishes when an example is created.
         * Part of the contract between the services, overridable because each
         * system is deployed under a different name per environment.
         */
        EXAMPLE_CREATED_TYPE: z
            .string()
            .min(1)
            .default("my-org.upstream-service.example_created"),

        /** How many times the consumer tries to reach the database before giving up. */
        STORE_CONNECTION_RETRIES: RabbitMqEnvironmentSchema.positiveInteger.default(3),
        /** How long it waits between those attempts. */
        STORE_CONNECTION_RETRY_DELAY_MS: RabbitMqEnvironmentSchema.positiveInteger.default(1_000),

        /**
         * Whether one row is written per publish, confirm and claim.
         *
         * They are buffered and written outside the acknowledgement and confirm
         * paths, so this never slows the message path down: what it costs is a
         * table that grows and that retention has to bound.
         */
        RESILIENTMQ_METRICS_ENABLED: RabbitMqEnvironmentSchema.flag("true"),
        /**
         * How many metrics are held in memory while the database is
         * unavailable. Past this the oldest are dropped: a metric is never
         * worth delaying an acknowledgement for.
         */
        RESILIENTMQ_METRICS_BUFFER_CAPACITY:
            RabbitMqEnvironmentSchema.positiveInteger.default(10_000),
        /** How many metrics are written per pass of that buffer. */
        RESILIENTMQ_METRICS_BATCH_SIZE: RabbitMqEnvironmentSchema.positiveInteger.default(100),
    };

    /**
     * The exchange this service is fed by, when the environment names none.
     *
     * Binding to nothing is a consumer that starts, connects, and receives
     * nothing, so a development environment gets one binding without asking.
     */
    private static readonly DEFAULT_EXCHANGES = [
        { name: "my-exchange", type: "topic", routingKey: "my-org.upstream-service.#" },
    ];

    /**
     * Gathers the exchanges the consume queue is bound to.
     *
     * They are numbered from one, because a service
     * can be fed by more than one publisher and each publishes on an exchange of
     * its own. The unnumbered names are read as the first of them, so a
     * deployment that only ever had one keeps working untouched.
     *
     * @param source - The raw environment.
     * @returns The exchanges, as one value to validate.
     */
    public static derive(source: Record<string, unknown>): Record<string, unknown> {
        const exchanges: Record<string, unknown>[] = [];

        const first = this.exchangeAt(source, "");

        if (first) exchanges.push(first);

        for (let index = 1; ; index++) {
            const numbered = this.exchangeAt(source, `_${index}`);

            if (!numbered) break;

            exchanges.push(numbered);
        }

        return {
            RABBITMQ_CONSUME_EXCHANGES: exchanges.length > 0
                ? exchanges
                : RabbitMqEnvironmentSchema.DEFAULT_EXCHANGES,
        };
    }

    /**
     * One exchange, as the environment spells it under a suffix.
     *
     * @param source - The raw environment.
     * @param suffix - What the variables of this one end in, empty for the
     *                 unnumbered form.
     * @returns The exchange, or null when the environment does not name one.
     */
    private static exchangeAt(
        source: Record<string, unknown>,
        suffix: string,
    ): Record<string, unknown> | null {
        const name = source[`RABBITMQ_CONSUME_EXCHANGE_NAME${suffix}`];
        const type = source[`RABBITMQ_CONSUME_EXCHANGE_TYPE${suffix}`];
        const routingKey = source[`RABBITMQ_CONSUME_ROUTING_KEY${suffix}`];

        if (!name || !type || !routingKey) return null;

        return { name, type, routingKey };
    }
}
