import RuntimeSchema, { type RuntimeName } from "./schemas/runtime/runtime.schema";
import type { Environment } from "../types/config/environment.types";

export type { RuntimeName } from "./schemas/runtime/runtime.schema";

/**
 * Checks the environment once, at startup, and refuses to start without it.
 *
 * A missing or malformed variable stops the process here, rather than surfacing
 * as the string "undefined" halfway through a write.
 *
 * Scoped to the runtime being started: the publisher never needs `MAIL_HOST`,
 * and the seed never needs a RabbitMQ exchange to be declared, so neither is
 * asked of a deployment that runs one process without the other. See
 * `RuntimeSchema` for which section belongs to which runtime,
 * and why.
 */
export default class EnvironmentValidator {
    /**
     * Validates the environment a runtime reads.
     *
     * Typed as a `Partial<Environment>` even though an undefined runtime — every
     * section there is, see `RuntimeSchema.sectionsFor` — genuinely returns the
     * whole thing: the two shapes come from one overloaded implementation, and a
     * caller that knows which it asked for narrows the result itself.
     *
     * @param runtime - Process whose environment is being validated, or
     *                  undefined to validate every section there is.
     * @param source - The raw environment.
     * @returns The environment, coerced to the types the runtime expects.
     * @throws Error naming every variable that is missing or malformed.
     */
    public static validate(runtime: RuntimeName | undefined, source: Record<string, unknown>): Partial<Environment> {
        const gathered = RuntimeSchema.sectionsFor(runtime).reduce(
            (acc, section) => ({ ...acc, ...section.derive?.(source) }),
            {},
        );
        const result = RuntimeSchema.for(runtime).safeParse({ ...source, ...gathered });

        if (result.success) return result.data as Partial<Environment>;

        const problems = result.error.issues
            .map((issue) => `  ${issue.path.join(".")}: ${issue.message}`)
            .join("\n");

        throw new Error(`The ${runtime ?? "full"} environment is not usable:\n${problems}`);
    }
}
