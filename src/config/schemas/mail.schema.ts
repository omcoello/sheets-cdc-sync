import { z } from "zod";

/**
 * How this service sends mail, and to whom the example notice goes.
 *
 * Mail is sent from queued processors only, never from a handler or a
 * controller: an SMTP server that is down must not fail a message or a request.
 */
export class MailEnvironmentSchema {
    /** A variable that must be a positive integer, however the environment spells it. */
    private static readonly positiveInteger = z.coerce.number().int().positive();

    public static readonly shape = {
        /**
         * Whether mail is sent at all.
         *
         * Off by default, so a development environment that is not meant to send
         * mail does not need an SMTP server to start.
         */
        MAIL_ENABLED: z
            .enum(["true", "false"])
            .default("false")
            .transform((value) => value === "true"),

        MAIL_HOST: z.string().default(""),
        MAIL_PORT: MailEnvironmentSchema.positiveInteger.default(587),
        MAIL_SECURE: z
            .enum(["true", "false"])
            .default("false")
            .transform((value) => value === "true"),
        MAIL_USERNAME: z.string().default(""),
        MAIL_PASSWORD: z.string().default(""),
        MAIL_FROM: z.string().default("no-reply@example.com"),

        /** Who receives the example notice, as addresses separated by commas. */
        MAIL_EXAMPLE_RECIPIENTS: z
            .string()
            .default("")
            .transform((value) => value.split(",").map((address) => address.trim()).filter(Boolean)),
    };
}
