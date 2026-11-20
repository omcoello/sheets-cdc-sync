import { Logger } from "@nestjs/common";
import type { PrismaEventStores } from "@resilientmq/prisma-connector";
import type { PrismaService } from "../../database/prisma.service";

/** The connector's outbox store, as much of it as this file touches. */
type PublisherStore = Pick<PrismaEventStores["publisher"], "releasePublishEvent">;

/** What the store is handed when a publication has to be given up on. */
type ReleaseRequest = Parameters<PublisherStore["releasePublishEvent"]>[0];

/**
 * Stops the outbox retrying a publication the broker will never route.
 *
 * A message comes back `unroutable` when the exchange it was published to has
 * no binding matching its routing key. Nothing about that changes by trying
 * again: the outbox released the row, the row went back to
 * `PUBLICATION_ERROR`, `PUBLICATION_ERROR` is claimable as soon as its next
 * attempt is due, and the next pass a second later published it again. An
 * event type no queue binds yet goes round that loop for ever — hundreds of
 * thousands of failed publications an hour, enough traffic to miss the AMQP
 * heartbeat and take the connection down with it, which turns a topology gap
 * into a publisher that never publishes anything at all.
 *
 * So an unroutable publication is parked instead of released. The row keeps
 * its payload and the error that explains it, under a status the connector
 * does not consider ready, and the loop stops. Nothing is thrown away: once
 * something binds the routing key, the parked rows are one `UPDATE` away from
 * being publishable again.
 *
 * This is deliberately not a retry policy. Every other failure — a broker that
 * is down, a channel that closed mid-publish — is still released and tried
 * again, because those do pass.
 */
export default class UnroutablePublications {
    /**
     * What the broker's own return message says, as the connector words it.
     *
     * Matched on the text because that is all the connector gives: it rejects
     * every publication with a plain `Error`, and this is the only one of them
     * that retrying cannot fix.
     */
    private static readonly RETURNED_UNROUTABLE = /was returned as unroutable/i;

    /**
     * Status a parked row is left under.
     *
     * Not one of the connector's: `PENDING_PUBLICATION` and
     * `PUBLICATION_ERROR` are exactly the two it claims, and `PUBLISHED` would
     * say the message arrived. A status it has never heard of is one it will
     * not pick up, which is the whole point.
     */
    private static readonly PARKED = "UNROUTABLE";

    private static readonly logger = new Logger(UnroutablePublications.name);

    /**
     * Wraps a publisher store so unroutable failures park rather than release.
     *
     * The store is the connector's own and every other method of it is left
     * exactly as it was; only the release is decided differently, and only for
     * the one error that a later attempt cannot change.
     *
     * @param store - The connector's publisher store.
     * @param prisma - Client the outbox rows are written through.
     * @param namespace - Namespace whose rows this deployment owns.
     * @returns The same store, releasing everything except the unroutable.
     */
    public static park<T extends PublisherStore>(
        store: T,
        prisma: PrismaService,
        namespace: string,
    ): T {
        const release = store.releasePublishEvent?.bind(store);

        if (!release) return store;

        store.releasePublishEvent = async (request: ReleaseRequest): Promise<boolean> => {
            const messageId = request.event?.messageId;

            if (!this.isUnroutable(request.error) || !messageId) {
                return await release(request);
            }

            const parked = await prisma.resilientMqOutboxEvent.updateMany({
                where: { namespace, messageId },
                data: {
                    status: this.PARKED,
                    serviceId: null,
                    instanceId: null,
                    fencingToken: null,
                    leaseExpiresAt: null,
                    nextAttemptAt: null,
                    errorName: request.error?.name ?? "Error",
                    errorMessage: request.error?.message ?? null,
                    updatedAt: new Date(),
                },
            });

            if (parked.count === 0) return await release(request);

            this.logger.warn(
                `Parked ${messageId}: nothing binds its routing key, so publishing it again `
                + `would fail the same way. It stays in the outbox as ${this.PARKED}.`,
            );

            return true;
        };

        return store;
    }

    /**
     * Whether the broker returned the message for want of a binding.
     *
     * @param error - What the publication failed with.
     * @returns True when trying again cannot help.
     */
    private static isUnroutable(error?: Error): boolean {
        return Boolean(error?.message && this.RETURNED_UNROUTABLE.test(error.message));
    }
}
