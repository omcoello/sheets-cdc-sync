import { z } from "zod";

/**
 * What a process needs to write an announcement into the outbox.
 *
 * Its own section rather than part of the broker's, because writing to the
 * outbox needs no broker at all: the row is written in the same transaction as
 * the change it announces, and only the publisher ever talks to RabbitMQ. A
 * worker that announces has no broker settings, and would fail on
 * `RABBITMQ_PUBLISH_APP_ID` not existing there if this lived with them.
 *
 * Read by every runtime that writes or empties the outbox — subscriber,
 * worker and publisher — and **all of them must carry the same values**:
 * a row written under another namespace is one the publisher never picks up,
 * and an announcement under another app id is one consumers never match.
 */
export class OutboxEnvironmentSchema {
    public static readonly shape = {
        /**
         * What this service publishes its own events under.
         *
         * The type of every event it publishes is this and a suffix such as
         * `.example_processed`, and consumers downstream match on it. **Changing it is a breaking
         * change for them**, which is why it is spelled out here rather than
         * derived from `SERVICE_NAME`.
         */
        RABBITMQ_PUBLISH_APP_ID: z.string().min(1).default("my-org.sheets-cdc-sync"),

        /**
         * The partition the inbox and outbox rows of this deployment belong to.
         *
         * Every replica of one deployment must name the same one, or two of
         * them stop recognising each other's claims and send the same
         * announcement twice. Two deployments sharing a database must name
         * different ones, or each reads the other's message ids as handled.
         */
        RESILIENTMQ_NAMESPACE: z.string().min(1).default("my-org.sheets-cdc-sync"),
    };
}
