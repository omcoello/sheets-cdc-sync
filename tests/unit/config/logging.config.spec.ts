import { afterEach, describe, expect, it, vi } from "vitest";
import { Logger } from "@nestjs/common";
import LoggingConfig from "../../../src/config/logging.config";

describe("what a process logs", () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("keeps debug out of production", () => {
        // The whole point. Nest enables every level by default, so a
        // deployment that says nothing gets its consumer's debug lines
        // collected, shipped and stored, once per message.
        expect(LoggingConfig.levelsFor(LoggingConfig.defaultFor("production")))
            .toEqual(["error", "warn", "log"]);
    });

    it("leaves debug on everywhere else", () => {
        for (const environment of ["development", "integration", undefined]) {
            expect(LoggingConfig.levelsFor(LoggingConfig.defaultFor(environment)))
                .toContain("debug");
        }
    });

    it("lets a deployment override the environment's choice", () => {
        const applied = vi.spyOn(Logger, "overrideLogger").mockImplementation(() => undefined);

        LoggingConfig.configure("DEBUG", "production");

        expect(applied).toHaveBeenCalledWith(["error", "warn", "log", "debug"]);
    });

    it("falls back to the environment when nothing is configured", () => {
        const applied = vi.spyOn(Logger, "overrideLogger").mockImplementation(() => undefined);

        LoggingConfig.configure(undefined, "production");

        expect(applied).toHaveBeenCalledWith(["error", "warn", "log"]);
    });

    it("silences the process outright when asked to", () => {
        const applied = vi.spyOn(Logger, "overrideLogger").mockImplementation(() => undefined);

        LoggingConfig.configure("NONE", "production");

        expect(applied).toHaveBeenCalledWith(false);
    });

    it("reads a threshold however it was typed", () => {
        expect(LoggingConfig.levelsFor("WARNING")).toEqual(["error", "warn"]);
        expect(LoggingConfig.levelsFor("TRACE")).toContain("verbose");

        // Anything it does not recognise is the safe answer rather than an
        // error: a process that will not start because of a log level is worse
        // than one that logs a little less than somebody meant.
        expect(LoggingConfig.levelsFor("SOMETHING")).toEqual(["error", "warn", "log"]);
    });
});
