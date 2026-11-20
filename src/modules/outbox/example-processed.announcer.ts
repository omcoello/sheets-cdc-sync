import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Prisma } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { getActiveTransaction, type TransactionClient } from "@didactika/prisma-entity";
import { PrismaService } from "../../database/prisma.service";
import type { IExample } from "../../types/example/entities/example.interface";
import type { ExampleProcessedPayload } from "../../types/events/example-processed.types";

/**
 * Announces that an example was processed: the template for a published event.
 *
 * The announcement is written into the outbox **in the same transaction as the
 * change it announces**, so the two cannot disagree: a change recorded without
 * its announcement is a change nobody downstream ever hears about, and an
 * announcement without its change is a message about nothing. Sending it is
 * the publisher's pass over that table and may fail as often as it likes.
 */
@Injectable()
export class ExampleProcessedAnnouncer {
    /** What the publisher library calls an event that has not been sent yet. */
    private static readonly WAITING = "PENDING_PUBLICATION";

    /** What this service calls the event, after the name it publishes under. */
    private static readonly EVENT = "example_processed";

    public constructor(
        private readonly config: ConfigService,
        private readonly prisma: PrismaService,
    ) {}

    /** The full type of the event, as a consumer matches on it. */
    public get eventType(): string {
        const appId = this.config.getOrThrow<string>("RABBITMQ_PUBLISH_APP_ID");

        return `${appId}.${ExampleProcessedAnnouncer.EVENT}`;
    }

    /**
     * Writes the announcement of one processed example.
     *
     * @param example - The example as it now stands.
     * @returns Resolves once the announcement is waiting.
     */
    public async announce(example: IExample): Promise<void> {
        await this.client.resilientMqOutboxEvent.create({ data: this.announcementOf(example) });
    }

    /**
     * The outbox row that announces one example.
     *
     * @param example - The example as it now stands.
     * @returns The row to write.
     */
    private announcementOf(example: IExample): Prisma.ResilientMqOutboxEventCreateManyInput {
        const appId = this.config.getOrThrow<string>("RABBITMQ_PUBLISH_APP_ID");
        const namespace = this.config.getOrThrow<string>("RESILIENTMQ_NAMESPACE");
        const type = this.eventType;
        const messageId = randomUUID();
        const payload: ExampleProcessedPayload = {
            uuid: messageId,
            fired_at: new Date(),
            example_uuid: example.uuid,
            name: example.name,
            processed_at: example.processedAt ?? new Date(),
        };

        return {
            namespace,
            messageId,
            type,
            routingKey: type,
            status: ExampleProcessedAnnouncer.WAITING,
            payloadJson: ExampleProcessedAnnouncer.asJson(payload),
            propertiesJson: ExampleProcessedAnnouncer.asJson(
                this.propertiesOf(messageId, type, appId, payload.fired_at),
            ),
        };
    }

    /**
     * The client the outbox row is written on.
     *
     * Inside a transaction it has to be that transaction — that is the whole
     * point of announcing here rather than after — and outside one it is the
     * base client.
     *
     * @returns The transactional client when one is open, the base one otherwise.
     */
    private get client(): PrismaService | TransactionClient {
        return getActiveTransaction() ?? this.prisma;
    }

    /**
     * Puts a value in the column the way the connector reads it back.
     *
     * Announcing writes the outbox row itself, because the connector's own
     * store has no transaction to write in. So this is the one place that has to
     * agree with the connector about what a stored event looks like: the value
     * itself, in a native JSON column. It goes through JSON on the way in,
     * because what is announced carries instants and a JSON column does not.
     *
     * @param value - What the message carries.
     * @returns The column as the connector expects to find it.
     */
    private static asJson(value: unknown): Prisma.InputJsonValue {
        return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
    }

    /**
     * What the broker is told about a message.
     *
     * `deliveryMode` 2 is persistent: the broker writes the message to disk and
     * a restart does not lose it. It has to be set, because the outbox row is
     * marked sent the moment it is handed over.
     *
     * @param messageId - The identifier of the announcement.
     * @param type - What the event is called.
     * @param appId - Who is publishing it.
     * @param firedAt - When it was announced.
     * @returns The properties the message travels with.
     */
    private propertiesOf(
        messageId: string,
        type: string,
        appId: string,
        firedAt: Date,
    ): Record<string, unknown> {
        return {
            appId,
            type,
            timestamp: firedAt.getTime(),
            messageId,
            deliveryMode: 2,
            headers: { content_type: "application/json", type },
            contentType: "application/json",
        };
    }
}
