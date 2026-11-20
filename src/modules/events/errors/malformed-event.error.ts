/**
 * A message that does not carry what its type promises.
 *
 * Its own error, because it says something a failed write does not: trying again
 * will not help, and what is wrong is the message rather than this service.
 */
export class MalformedEventError extends Error {
    /** Identifier of the message that could not be read. */
    public readonly messageId: string;

    public constructor(messageId: string, reason: string) {
        super(`Message ${messageId} cannot be read: ${reason}`);

        this.name = "MalformedEventError";
        this.messageId = messageId;
    }
}
