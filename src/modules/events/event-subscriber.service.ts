import { Injectable, Logger, type OnApplicationShutdown } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ResilientConsumer, type EventControl, type EventMessage } from "@resilientmq/core";
import { EventSubscriptionRegistry } from "./event-subscription.registry";
import { EventStores } from "../resilientmq/event-stores";
import ResilientMqLoggingAdapter from "./resilient-mq-logging.adapter";
import type { ConsumeExchange } from "../../types/config/environment.types";

/**
 * Consumes what its publishers put on the bus.
 *
 * The queue is durable and bound to the exchanges its publishers use, so a
 * restart of this service loses nothing: what happened while it was down is
 * waiting when it comes back.
 *
 * A message with no identifier is skipped rather than applied. The identifier is
 * what makes a redelivery recognisable, and the broker promises at least once:
 * without one there is no telling a second arrival from a second change.
 */
@Injectable()
export class EventSubscriberService implements OnApplicationShutdown {
    private readonly logger = new Logger(EventSubscriberService.name);

    private consumer: ResilientConsumer | null = null;

    public constructor(
        private readonly config: ConfigService,
        private readonly subscriptions: EventSubscriptionRegistry,
        private readonly stores: EventStores,
    ) {}

    /**
     * Warns when the database pool cannot serve every message in flight.
     *
     * A handler holds a connection for most of its life — it reads what it
     * needs, writes the record and writes what it announces — so prefetch is,
     * in practice, how many connections the consumer wants at once. With fewer
     * than that the surplus waits, and because the wait happens inside the
     * handler it is counted as the event's own processing time: the events that
     * make the most queries look slowest, and nothing in a profile of them says
     * why.
     */
    private warnIfPoolIsSmallerThanPrefetch(): void {
        const pool = Number(process.env.DB_CONNECTION_LIMIT);
        const prefetch = this.config.getOrThrow<number>("RABBITMQ_PREFETCH");

        if (!Number.isFinite(pool) || pool <= 0 || pool >= prefetch) return;

        this.logger.warn(
            `DB_CONNECTION_LIMIT is ${pool} and RABBITMQ_PREFETCH is ${prefetch}: `
            + `${prefetch - pool} message(s) in flight will wait for a connection, `
            + `and that wait is counted as their processing time.`,
        );
    }

    /**
     * Starts consuming.
     *
     * An empty exchange name means the default exchange, which routes to the
     * queue its routing key names. The property has to be left off entirely
     * rather than passed empty: the library declares whatever exchange it is
     * given, and RabbitMQ refuses to declare that one.
     *
     * @returns Resolves once the consumer is bound and listening.
     */
    public async start(): Promise<void> {
        if (this.consumer) return;

        ResilientMqLoggingAdapter.configure();

        const subscriptions = this.subscriptions.build();
        const stores = await this.stores.load();

        this.warnIfPoolIsSmallerThanPrefetch();

        const retryExchangeName = this.config.getOrThrow<string>("RABBITMQ_RETRY_EXCHANGE");
        const retryExchange = retryExchangeName
            ? {
                exchange: {
                    name: retryExchangeName,
                    type: this.config.getOrThrow<"direct">("RABBITMQ_RETRY_EXCHANGE_TYPE"),
                    routingKey: this.config.getOrThrow<string>("RABBITMQ_RETRY_ROUTING_KEY"),
                },
            }
            : {};

        const consumer = new ResilientConsumer({
            connection: {
                protocol: this.config.getOrThrow<"amqp">("RABBITMQ_PROTOCOL"),
                hostname: this.config.getOrThrow<string>("RABBITMQ_HOST"),
                port: this.config.getOrThrow<number>("RABBITMQ_PORT"),
                username: this.config.getOrThrow<string>("RABBITMQ_USERNAME"),
                password: this.config.getOrThrow<string>("RABBITMQ_PASSWORD"),
                vhost: this.config.getOrThrow<string>("RABBITMQ_VHOST"),
            },
            consumeQueue: {
                queue: this.config.getOrThrow<string>("RABBITMQ_CONSUME_QUEUE_NAME"),
                options: { durable: true, autoDelete: false },
                exchanges: [...this.config.getOrThrow<ConsumeExchange[]>("RABBITMQ_CONSUME_EXCHANGES")],
            },
            retryQueue: {
                queue: this.config.getOrThrow<string>("RABBITMQ_RETRY_QUEUE_NAME"),
                options: { durable: true },
                ...retryExchange,
                maxAttempts: this.config.getOrThrow<number>("RABBITMQ_RETRY_MAX_ATTEMPTS"),
                ttlMs: this.config.getOrThrow<number>("RABBITMQ_RETRY_TTL_MS"),
            },
            deadLetterQueue: {
                queue: this.config.getOrThrow<string>("RABBITMQ_DEAD_LETTER_QUEUE_NAME"),
                options: { durable: true },
                exchange: {
                    name: this.config.getOrThrow<string>("RABBITMQ_DEAD_LETTER_EXCHANGE"),
                    type: this.config.getOrThrow<"direct">("RABBITMQ_DEAD_LETTER_EXCHANGE_TYPE"),
                    routingKey: this.config.getOrThrow<string>("RABBITMQ_DEAD_LETTER_ROUTING_KEY"),
                },
            },
            prefetch: this.config.getOrThrow<number>("RABBITMQ_PREFETCH"),
            reconnectDelayMs: this.config.getOrThrow<number>("RABBITMQ_RECONNECT_DELAY_MS"),
            reconnectMaxDelayMs: this.config.getOrThrow<number>("RABBITMQ_RECONNECT_MAX_DELAY_MS"),
            processingTimeoutMs: this.config.getOrThrow<number>("RABBITMQ_PROCESSING_TIMEOUT_MS"),
            shutdownTimeoutMs: this.config.getOrThrow<number>("RABBITMQ_SHUTDOWN_TIMEOUT_MS"),
            ignoreUnknownEvents: this.config.getOrThrow<boolean>("RABBITMQ_IGNORE_UNKNOWN_MESSAGES"),
            ...stores.consumerOptions,
            storeConnectionRetries: this.config.getOrThrow<number>("STORE_CONNECTION_RETRIES"),
            storeConnectionRetryDelayMs:
                this.config.getOrThrow<number>("STORE_CONNECTION_RETRY_DELAY_MS"),
            eventsToProcess: subscriptions,
            events: {
                onEventStart: (message: EventMessage, control: EventControl) => {
                    if (!message.messageId) control.skipEvent = true;
                },
            },
        });

        await consumer.start();

        this.consumer = consumer;

        this.logger.log(`Consuming ${subscriptions.length} kinds of event`);
    }

    /**
     * Stops consuming and releases the connection.
     *
     * @returns Resolves once it is stopped.
     */
    public async stop(): Promise<void> {
        const consumer = this.consumer;

        this.consumer = null;

        if (consumer) await consumer.stop();

        await this.stores.flushMetrics();
    }

    /**
     * Stops when the application does.
     *
     * @returns Resolves once it is stopped.
     */
    public async onApplicationShutdown(): Promise<void> {
        await this.stop();
    }
}
