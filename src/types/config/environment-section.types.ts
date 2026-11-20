import type { ZodRawShape } from "zod";

/**
 * One part of the environment, as the validator reads it.
 *
 * A part declares the variables it owns and, when some of them cannot be
 * declared one by one, how to gather them: a list that grows by suffix is not a
 * fixed set of names, so it is collected first and validated as a list.
 */
export interface EnvironmentSection {
    /** The variables this part owns. */
    readonly shape: ZodRawShape;

    /**
     * Gathers what the raw environment spells across several variables.
     *
     * @param source - The raw environment.
     * @returns The values to validate alongside it.
     */
    derive?(source: Record<string, unknown>): Record<string, unknown>;
}
