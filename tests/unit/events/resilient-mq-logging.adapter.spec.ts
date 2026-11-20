import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Logger } from "@nestjs/common";
import * as resilientLogger from "@resilientmq/core/dist/logger/logger";
import ResilientMqLoggingAdapter from "../../../src/modules/events/resilient-mq-logging.adapter";

describe("ResilientMqLoggingAdapter", () => {
    beforeEach(() => {
        // configure() only ever installs once per process; reset that latch so
        // each test exercises a fresh install.
        (ResilientMqLoggingAdapter as unknown as { configured: boolean }).configured = false;
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("does not log an unroutable publish as an error", () => {
        const debugSpy = vi.spyOn(Logger.prototype, "debug").mockImplementation(() => undefined);
        const errorSpy = vi.spyOn(Logger.prototype, "error").mockImplementation(() => undefined);

        ResilientMqLoggingAdapter.configure();

        const unroutable = new Error("[AMQP] Message abc-123 was returned as unroutable");

        resilientLogger.log("error", "[Publisher] Pending publication failed for abc-123", unroutable);

        expect(errorSpy).not.toHaveBeenCalled();
        expect(debugSpy).toHaveBeenCalledWith(
            "[Publisher] Pending publication failed for abc-123",
            unroutable,
        );
    });

    it("still logs a genuine publish failure as an error", () => {
        const debugSpy = vi.spyOn(Logger.prototype, "debug").mockImplementation(() => undefined);
        const errorSpy = vi.spyOn(Logger.prototype, "error").mockImplementation(() => undefined);

        ResilientMqLoggingAdapter.configure();

        const connectionFailure = new Error("[AMQP] Failed to connect");

        resilientLogger.log("error", "[AMQP] Failed to connect", connectionFailure);

        expect(errorSpy).toHaveBeenCalledWith("[AMQP] Failed to connect", connectionFailure);
        expect(debugSpy).not.toHaveBeenCalled();
    });

    it("still logs a nacked publish that is not about routing as an error", () => {
        const errorSpy = vi.spyOn(Logger.prototype, "error").mockImplementation(() => undefined);

        ResilientMqLoggingAdapter.configure();

        const nack = new Error("[AMQP] Publish was nacked by the broker");

        resilientLogger.log("error", "[Publisher] Pending publication failed for abc-123", nack);

        expect(errorSpy).toHaveBeenCalledWith(
            "[Publisher] Pending publication failed for abc-123",
            nack,
        );
    });

    it("lets a gated call site through, so a publisher confirmation is never skipped upstream of the adapter", () => {
        const logSpy = vi.spyOn(Logger.prototype, "log").mockImplementation(() => undefined);

        ResilientMqLoggingAdapter.configure();

        expect(resilientLogger.isLogLevelEnabled("info")).toBe(true);

        if (resilientLogger.isLogLevelEnabled("info")) {
            resilientLogger.log("info", "[Publisher] Confirmed abc-123");
        }

        expect(logSpy).toHaveBeenCalledWith("[Publisher] Confirmed abc-123");
    });
});
