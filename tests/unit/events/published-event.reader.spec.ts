import { describe, expect, it } from "vitest";
import type { EventMessage } from "@resilientmq/core";
import { PublishedEventReader } from "../../../src/modules/events/published-event.reader";
import { MalformedEventError } from "../../../src/modules/events/errors/malformed-event.error";

const reader = new PublishedEventReader();

const EXAMPLE = "7f9c2a52-0d7e-4c55-9d4b-6f0b8a3e1c11";

/**
 * An example being created, as the upstream service publishes it.
 *
 * @param payload - What this case says on top of the usual payload.
 * @param properties - What the broker stamped on the message.
 * @returns The message.
 */
function anExampleCreated(
    payload: Record<string, unknown> = {},
    properties: Record<string, unknown> = {},
): EventMessage {
    return {
        messageId: "482a4753-34ed-4431-864c-3918538c2fd7",
        type: "my-org.upstream-service.example_created",
        payload: {
            uuid: "482a4753-34ed-4431-864c-3918538c2fd7",
            fired_at: "2026-06-13T23:03:24.190Z",
            example: { uuid: EXAMPLE, name: "An example" },
            ...payload,
        },
        properties,
    } as EventMessage;
}

describe("reading an example being created", () => {
    it("reads the example and the instant it happened", () => {
        const event = reader.readExampleCreated(anExampleCreated());

        expect(event.exampleUuid).toBe(EXAMPLE);
        expect(event.name).toBe("An example");
        expect(event.envelope.firedAt.toISOString()).toBe("2026-06-13T23:03:24.190Z");
    });

    it("takes the instant the broker stamped when the payload carries none", () => {
        const event = reader.readExampleCreated(anExampleCreated({ fired_at: null }, { timestamp: 1_780_000_000 }));

        expect(event.envelope.firedAt.getTime()).toBe(1_780_000_000_000);
    });

    describe("refuses what it cannot read, saying what is missing", () => {
        it("when there is no example", () => {
            expect(() => reader.readExampleCreated(anExampleCreated({ example: undefined })))
                .toThrowError(/no example/);
        });

        it("when the example has no name", () => {
            expect(() => reader.readExampleCreated(anExampleCreated({ example: { uuid: EXAMPLE } })))
                .toThrowError(/no name/);
        });

        it("when there is no instant anywhere", () => {
            expect(() => reader.readExampleCreated(anExampleCreated({ fired_at: undefined })))
                .toThrowError(/no instant/);
        });

        it("with an error that names the message", () => {
            try {
                reader.readExampleCreated(anExampleCreated({ example: "not an object" }));
            } catch (error) {
                expect(error).toBeInstanceOf(MalformedEventError);
                expect((error as MalformedEventError).messageId).toBe("482a4753-34ed-4431-864c-3918538c2fd7");

                return;
            }

            throw new Error("the message was read");
        });
    });
});
