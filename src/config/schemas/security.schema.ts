import { z } from "zod";

/**
 * The key this service encrypts its own secrets with (see `CryptoUtils`).
 *
 * A key of its own, never shared with another service, so a leaked key exposes
 * one service's secrets and not the platform's.
 *
 * Every runtime that encrypts or decrypts a stored secret has to carry **the
 * same one**: changing it without re-encrypting leaves every stored secret
 * unreadable. Add this section to a runtime in `RuntimeSchema` only when it
 * reads a stored secret.
 */
export class SecurityEnvironmentSchema {
    public static readonly shape = {
        SECURITY_CRYPTO_KEY: z.string().min(1),
    };
}
