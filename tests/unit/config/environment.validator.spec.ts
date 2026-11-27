import { describe, expect, it } from "vitest";
import EnvironmentValidator from "../../../src/config/environment.validator";
import type { Environment } from "../../../src/types/config/environment.types";

/** A key of the right size, which is all the check looks at. */
const KEY = Buffer.alloc(32, 7).toString("base64");

/** The least an environment has to say for the check to pass. */
const MINIMAL = {
    DATABASE_URL: "postgresql://postgres:postgres@localhost:5432/sheets-cdc-sync",
    SECURITY_CRYPTO_KEY: KEY,
};

/**
 * Checks the environment the way the application does, every section — an
 * undefined runtime genuinely returns the whole `Environment`, not a partial
 * one; see `EnvironmentValidator.validate`'s own doc comment.
 *
 * @param overrides - What this case says on top of the minimum.
 * @returns The checked environment.
 */
function validate(overrides: Record<string, unknown> = {}): Environment {
    return EnvironmentValidator.validate(undefined, { ...MINIMAL, ...overrides }) as Environment;
}

describe("EnvironmentValidator", () => {
    it("accepts an environment that says nothing but the connection string", () => {
        const environment = validate();

        expect(environment.SERVICE_NAME).toBe("sheets-cdc-sync");
        expect(environment.SERVICE_ENVIRONMENT).toBe("development");
        expect(environment.DB_NAME).toBe("sheets-cdc-sync");
    });

    it("refuses an environment with no connection string, naming it", () => {
        expect(() => EnvironmentValidator.validate(undefined, {}))
            .toThrowError(/DATABASE_URL/);
    });

    it("names every problem at once rather than the first", () => {
        const failure = (() => {
            try {
                validate({ DB_PORT: "not a port", SERVICE_ENVIRONMENT: "staging" });

                return null;
            } catch (error) {
                return error as Error;
            }
        })();

        expect(failure).not.toBeNull();
        expect(failure?.message).toContain("DB_PORT");
        expect(failure?.message).toContain("SERVICE_ENVIRONMENT");
    });

    it("coerces what the environment can only spell as a string", () => {
        const environment = validate({ DB_PORT: "5433", DB_CONNECTION_LIMIT: "40" });

        expect(environment.DB_PORT).toBe(5433);
        expect(environment.DB_CONNECTION_LIMIT).toBe(40);
    });

    it("reads a flag as a boolean and not as a non-empty string", () => {
        expect(validate().RESILIENTMQ_METRICS_ENABLED).toBe(true);
        expect(validate({ RESILIENTMQ_METRICS_ENABLED: "false" }).RESILIENTMQ_METRICS_ENABLED)
            .toBe(false);
        expect(validate().MAIL_ENABLED).toBe(false);
        expect(validate({ MAIL_ENABLED: "true" }).MAIL_ENABLED).toBe(true);
    });

    it("refuses a flag spelled as anything but true or false", () => {
        expect(() => validate({ RESILIENTMQ_METRICS_ENABLED: "yes" }))
            .toThrowError(/RESILIENTMQ_METRICS_ENABLED/);
    });

    describe("the exchanges the consume queue is bound to", () => {
        it("binds to the default exchange when the environment names none", () => {
            const { RABBITMQ_CONSUME_EXCHANGES: exchanges } = validate();

            expect(exchanges).toEqual([
                { name: "my-exchange", type: "topic", routingKey: "my-org.upstream-service.#" },
            ]);
        });

        it("reads the unnumbered names as the first exchange", () => {
            const { RABBITMQ_CONSUME_EXCHANGES: exchanges } = validate({
                RABBITMQ_CONSUME_EXCHANGE_NAME: "only-one",
                RABBITMQ_CONSUME_EXCHANGE_TYPE: "fanout",
                RABBITMQ_CONSUME_ROUTING_KEY: "only-one",
            });

            expect(exchanges).toEqual([
                { name: "only-one", type: "fanout", routingKey: "only-one" },
            ]);
        });

        it("reads the numbered ones in order and stops at the first gap", () => {
            const { RABBITMQ_CONSUME_EXCHANGES: exchanges } = validate({
                RABBITMQ_CONSUME_EXCHANGE_NAME_1: "first",
                RABBITMQ_CONSUME_EXCHANGE_TYPE_1: "fanout",
                RABBITMQ_CONSUME_ROUTING_KEY_1: "first",
                RABBITMQ_CONSUME_EXCHANGE_NAME_2: "second",
                RABBITMQ_CONSUME_EXCHANGE_TYPE_2: "topic",
                RABBITMQ_CONSUME_ROUTING_KEY_2: "second.#",
                // 3 is missing, so 4 is never reached.
                RABBITMQ_CONSUME_EXCHANGE_NAME_4: "unreachable",
                RABBITMQ_CONSUME_EXCHANGE_TYPE_4: "topic",
                RABBITMQ_CONSUME_ROUTING_KEY_4: "unreachable.#",
            });

            expect(exchanges.map((exchange) => exchange.name)).toEqual(["first", "second"]);
        });

        it("refuses a routing key that ends in a dot", () => {
            expect(() => validate({
                RABBITMQ_CONSUME_EXCHANGE_NAME_1: "first",
                RABBITMQ_CONSUME_EXCHANGE_TYPE_1: "topic",
                RABBITMQ_CONSUME_ROUTING_KEY_1: "my-org.upstream-service.",
            })).toThrowError(/unquoted wildcard/);
        });
    });

    it("splits the mail recipients and drops the empty ones", () => {
        expect(validate({ MAIL_EXAMPLE_RECIPIENTS: " a@example.com, ,b@example.com" }).MAIL_EXAMPLE_RECIPIENTS)
            .toEqual(["a@example.com", "b@example.com"]);
    });

    describe("per runtime", () => {
        it.each(["publisher", "subscriber", "example"] as const)(
            "%s: starts on the database alone, its own defaults covering the rest",
            (runtime) => {
                expect(() => EnvironmentValidator.validate(runtime, MINIMAL)).not.toThrow();
            },
        );

        it("seed: refuses to start without the key stored secrets are encrypted with", () => {
            const { SECURITY_CRYPTO_KEY: _key, ...withoutTheKey } = MINIMAL;

            expect(() => EnvironmentValidator.validate("seed", withoutTheKey))
                .toThrowError(/SECURITY_CRYPTO_KEY/);
        });

        it("publisher: is not asked for the key, which it never reads", () => {
            const { SECURITY_CRYPTO_KEY: _key, ...withoutTheKey } = MINIMAL;

            expect(() => EnvironmentValidator.validate("publisher", withoutTheKey)).not.toThrow();
        });
    });

    describe("the resync job", () => {
        const ASKED = { ...MINIMAL, RESYNC_REASON: "events lost during a failover", RESYNC_REQUESTED_BY: "ops" };

        it("refuses to start without saying why and who asked", () => {
            expect(() => EnvironmentValidator.validate("resync", MINIMAL)).toThrowError(/RESYNC_REASON/);
        });

        it("reads every example when none is named", () => {
            expect(EnvironmentValidator.validate("resync", ASKED).RESYNC_EXAMPLE_UUIDS).toBe("all");
        });

        it("reads a list of uuids, trimmed and without repeats", () => {
            const environment = EnvironmentValidator.validate("resync", { ...ASKED, RESYNC_EXAMPLE_UUIDS: " a , b,a" });

            expect(environment.RESYNC_EXAMPLE_UUIDS).toEqual(["a", "b"]);
        });
    });
});
