import { Injectable } from "@nestjs/common";
import type { EventMessage } from "@resilientmq/core";
import { MalformedEventError } from "./errors/malformed-event.error";
import type { ExampleCreatedEvent, PublishedEventEnvelope } from "../../types/events/event.types";

/**
 * Reads what arrived, and refuses what cannot be read.
 *
 * Nothing downstream asks whether a field is there: a message missing what its
 * type promises is rejected here, named, and never becomes a half applied
 * change that nobody can explain later. Add one `read<Event>` method per
 * consumed event; the private helpers below are shared by all of them.
 */
@Injectable()
export class PublishedEventReader {
    /**
     * Reads the event that says an example was created upstream.
     *
     * @param message - The message as it arrived.
     * @returns The event, ready to apply.
     * @throws MalformedEventError when it carries no example, no uuid, no name
     *         or no instant.
     */
    public readExampleCreated(message: EventMessage): ExampleCreatedEvent {
        const payload = this.payloadOf(message);
        const example = this.objectIn(payload, "example", message);

        return {
            envelope: this.envelopeOf(message, payload),
            exampleUuid: this.textIn(example, "uuid", message, "the example has no uuid"),
            name: this.textIn(example, "name", message, "the example has no name"),
        };
    }

    /**
     * The body of a message.
     *
     * @param message - The message as it arrived.
     * @returns Its payload.
     * @throws MalformedEventError when it carries none.
     */
    private payloadOf(message: EventMessage): Record<string, unknown> {
        if (!this.isRecord(message.payload)) {
            throw new MalformedEventError(message.messageId, "it carries no payload");
        }

        return message.payload;
    }

    /**
     * What every event carries whoever published it.
     *
     * @param message - The message as it arrived.
     * @param payload - Its body.
     * @returns The envelope.
     * @throws MalformedEventError when it carries no instant.
     */
    private envelopeOf(message: EventMessage, payload: Record<string, unknown>): PublishedEventEnvelope {
        return {
            uuid: typeof payload.uuid === "string" ? payload.uuid : message.messageId,
            firedAt: this.firedAtOf(payload, message),
        };
    }

    /**
     * When the event happened.
     *
     * `fired_at` on the payload, and the instant the broker stamped on the
     * message when the payload carries none: a publisher that sends
     * `fired_at: null` would otherwise lose a message whose every other field
     * is there, and the broker's instant is the publisher's own clock at the
     * moment it published.
     *
     * @param payload - The body of the message.
     * @param message - The message, whose properties carry the broker's instant.
     * @returns The instant.
     * @throws MalformedEventError when neither carries one.
     */
    private firedAtOf(payload: Record<string, unknown>, message: EventMessage): Date {
        const fromTheBroker = message.properties?.timestamp;

        if ((payload.fired_at === null || payload.fired_at === undefined) && typeof fromTheBroker === "number") {
            return new Date(fromTheBroker * 1000);
        }

        return this.instantIn(payload.fired_at, message);
    }

    /**
     * Reads an instant the message carries.
     *
     * @param value - What the message carries where the instant should be.
     * @param message - The message, named in the error when it is not one.
     * @returns The instant.
     * @throws MalformedEventError when it is not one.
     */
    private instantIn(value: unknown, message: EventMessage): Date {
        if (typeof value !== "string" && typeof value !== "number") {
            throw new MalformedEventError(message.messageId, "it carries no instant");
        }

        const instant = new Date(value);

        if (Number.isNaN(instant.getTime())) {
            throw new MalformedEventError(message.messageId, `${String(value)} is not an instant`);
        }

        return instant;
    }

    /**
     * An object a message carries under a name.
     *
     * @param payload - The body of the message.
     * @param name - What the object is called.
     * @param message - The message, so a refusal can name itself.
     * @returns The object.
     * @throws MalformedEventError when it is not there.
     */
    private objectIn(
        payload: Record<string, unknown>,
        name: string,
        message: EventMessage,
    ): Record<string, unknown> {
        const value = payload[name];

        if (!this.isRecord(value)) {
            throw new MalformedEventError(message.messageId, `it carries no ${name}`);
        }

        return value;
    }

    /**
     * A field a message carries as text.
     *
     * @param holder - What holds the field.
     * @param name - What the field is called.
     * @param message - The message, so a refusal can name itself.
     * @param complaint - What to say when it is not there.
     * @returns The text.
     * @throws MalformedEventError when it is not there.
     */
    private textIn(
        holder: Record<string, unknown>,
        name: string,
        message: EventMessage,
        complaint: string,
    ): string {
        const value = holder[name];

        if (typeof value !== "string" || value.length === 0) {
            throw new MalformedEventError(message.messageId, complaint);
        }

        return value;
    }

    /**
     * Whether a value is an object with fields.
     *
     * @param value - The value to check.
     * @returns True when it is one.
     */
    private isRecord(value: unknown): value is Record<string, unknown> {
        return typeof value === "object" && value !== null && !Array.isArray(value);
    }
}
