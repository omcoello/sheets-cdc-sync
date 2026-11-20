import { z } from "zod";
import { ServiceEnvironmentSchema } from "../service.schema";
import { DatabaseEnvironmentSchema } from "../database.schema";
import { RabbitMqEnvironmentSchema } from "../rabbitmq.schema";
import { OutboxEnvironmentSchema } from "../outbox.schema";
import { MailEnvironmentSchema } from "../mail.schema";
import { SecurityEnvironmentSchema } from "../security.schema";
import { ExampleEnvironmentSchema } from "../example.schema";
import { ResyncEnvironmentSchema } from "../resync.schema";
import { SyncEnvironmentSchema } from "../sync.schema";
import type { EnvironmentSection } from "../../../types/config/environment-section.types";

/**
 * Independently deployable processes exposed by the service image.
 */
export type RuntimeName = "publisher" | "seed" | "resync" | "subscriber" | "example" | "sync";

/** What every runtime reads: the process's own identity, and where the database is. */
const BASE: readonly EnvironmentSection[] = [ServiceEnvironmentSchema, DatabaseEnvironmentSchema];

/**
 * Which section each runtime reads, beyond {@link BASE}.
 */
const SECTIONS: Record<RuntimeName, readonly EnvironmentSection[]> = {
    publisher: [...BASE, RabbitMqEnvironmentSchema, OutboxEnvironmentSchema],
    seed: [...BASE, SecurityEnvironmentSchema],
    resync: [...BASE, ResyncEnvironmentSchema],
    subscriber: [...BASE, RabbitMqEnvironmentSchema, OutboxEnvironmentSchema],
    example: [
        ...BASE,
        ExampleEnvironmentSchema,
        MailEnvironmentSchema,
        OutboxEnvironmentSchema,
    ],
    sync: [...BASE, SyncEnvironmentSchema],
};

/**
 * Every section there is, applied when nothing narrows the runtime.
 */
const ALL_SECTIONS: readonly EnvironmentSection[] = [
    ServiceEnvironmentSchema,
    DatabaseEnvironmentSchema,
    RabbitMqEnvironmentSchema,
    OutboxEnvironmentSchema,
    MailEnvironmentSchema,
    SecurityEnvironmentSchema,
    ExampleEnvironmentSchema,
    SyncEnvironmentSchema,
];

/** Resolves what a runtime's own process actually reads from the environment. */
export default class RuntimeSchema {
    public static sectionsFor(runtime?: RuntimeName): readonly EnvironmentSection[] {
        return runtime ? SECTIONS[runtime] : ALL_SECTIONS;
    }

    public static for(runtime?: RuntimeName): z.ZodType {
        return z.object(
            this.sectionsFor(runtime).reduce((shape, section) => ({ ...shape, ...section.shape }), {}),
        );
    }
}
