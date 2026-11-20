import { Injectable, Logger, type OnApplicationShutdown } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ResilientEventPublisher } from "@resilientmq/core";
import { EventStores } from "../resilientmq/event-stores";
import ResilientMqLoggingAdapter from "../events/resilient-mq-logging.adapter";

/**
 * Sends what is waiting in the outbox.
 *
 * The publisher never decides what to announce; it empties a table somebody
 * else filled. That separation is what makes an announcement survive anything
 * short of losing the database: the broker being down, this process being
 * restarted mid-pass or the send failing outright all leave the row where it
 * is, and the next pass finds it.
 *
 * Only the publisher process starts it. Announcements are written by whichever
 * process recorded the change, and are sent by the one process that holds a
 * connection for it, so a change is not announced twice by two processes racing
 * over the same rows.
 */
@Injectable()
export class EventPublisherService implements OnApplicationShutdown {
    private readonly logger = new Logger(EventPublisherService.name);

    private publisher: ResilientEventPublisher | null = null;

    public constructor(
        private readonly config: ConfigService,
        private readonly stores: EventStores,
    ) {}

    /**
     * Starts emptying the outbox.
     *
     * @returns Resolves once the publisher is running.
     */
    public async start(): Promise<void> {
        if (this.publisher) return;

        ResilientMqLoggingAdapter.configure();

        const stores = await this.stores.load();

        this.publisher = new ResilientEventPublisher({
            connection: {
                protocol: this.config.getOrThrow<"amqp">("RABBITMQ_PROTOCOL"),
                hostname: this.config.getOrThrow<string>("RABBITMQ_HOST"),
                port: this.config.getOrThrow<number>("RABBITMQ_PORT"),
                username: this.config.getOrThrow<string>("RABBITMQ_USERNAME"),
                password: this.config.getOrThrow<string>("RABBITMQ_PASSWORD"),
                vhost: this.config.getOrThrow<string>("RABBITMQ_VHOST"),
            },
            exchange: {
                name: this.config.getOrThrow<string>("RABBITMQ_PUBLISH_EXCHANGE"),
                type: this.config.getOrThrow<"topic">("RABBITMQ_PUBLISH_EXCHANGE_TYPE"),
            },
            ...stores.publisherOptions,
            instantPublish: false,
            pendingEventsCheckIntervalMs: this.config.getOrThrow<number>("RABBITMQ_PUBLISH_INTERVAL_MS"),
            pendingEventsBatchSize: this.config.getOrThrow<number>("RABBITMQ_PUBLISH_BATCH_SIZE"),
            shutdownTimeoutMs: this.config.getOrThrow<number>("RABBITMQ_SHUTDOWN_TIMEOUT_MS"),
        });

        this.logger.log("Publishing what the outbox holds");
    }

    /**
     * Stops sending and lets go of the connection.
     *
     * What is still waiting stays waiting: it is a row in a table, and the next
     * process to start finds it.
     *
     * @returns Resolves once the connection is closed.
     */
    public async onApplicationShutdown(): Promise<void> {
        try {
            if (!this.publisher) return;

            const publisher = this.publisher;

            this.publisher = null;

            publisher.stopPendingEventsCheck();

            await publisher.disconnect();
        } finally {
            await this.stores.flushMetrics();
        }
    }
}
