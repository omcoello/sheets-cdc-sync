import { z } from "zod";

/**
 * What the resync job is asked to queue again.
 *
 * Only the resync job sets these, so they are validated only for it: no other
 * runtime is asked for a reason it never gives.
 */
export class ResyncEnvironmentSchema {
    public static readonly shape = {
        /**
         * The examples to process again: `all`, or uuids separated by commas.
         * Defaults to `all` because a job run by hand without a target is
         * almost always a full replay.
         */
        RESYNC_EXAMPLE_UUIDS: z
            .string()
            .default("all")
            .transform((value): readonly string[] | "all" => {
                const trimmed = value.trim();

                if (trimmed === "" || trimmed === "all") return "all";

                return [...new Set(trimmed.split(",").map((uuid) => uuid.trim()).filter(Boolean))];
            }),

        /** Why it was asked for, written on every queued row so somebody can tell later. */
        RESYNC_REASON: z.string().min(1),

        /** Who asked for it. */
        RESYNC_REQUESTED_BY: z.string().min(1),
    };
}
