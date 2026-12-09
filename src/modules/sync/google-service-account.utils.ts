import { createSign } from "node:crypto";

/**
 * The fields this service reads from a downloaded Google service-account key.
 *
 * The file also carries `project_id`, `private_key_id`, `client_id` and `type`;
 * they are deliberately not modelled, so a key reissued by Google keeps working
 * without a code change.
 */
export interface ServiceAccountKey {
    client_email: string;
    private_key: string;
    token_uri?: string;
}

/** Lifetime of the signed assertion, and so of the access token it buys. */
const ASSERTION_LIFETIME_SECONDS = 60 * 60;

/**
 * Reads and checks a downloaded service-account key.
 *
 * @param raw - Contents of the JSON key file.
 * @returns The fields needed to sign a token request.
 * @throws Error when the text is not a usable service-account key.
 */
export function parseServiceAccountKey(raw: string): ServiceAccountKey {
    let parsed: unknown;

    try {
        parsed = JSON.parse(raw);
    } catch (err) {
        throw new Error("The Google service-account key is not valid JSON.");
    }

    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
        throw new Error("The Google service-account key must be a JSON object.");
    }

    const key = parsed as Record<string, unknown>;
    const clientEmail = key.client_email;
    const privateKey = key.private_key;

    if (typeof clientEmail !== "string" || clientEmail.trim() === "") {
        throw new Error('The Google service-account key has no "client_email".');
    }
    if (typeof privateKey !== "string" || privateKey.trim() === "") {
        throw new Error('The Google service-account key has no "private_key".');
    }

    return {
        client_email: clientEmail.trim(),
        private_key: privateKey,
        token_uri: typeof key.token_uri === "string" && key.token_uri.trim() !== ""
            ? key.token_uri.trim()
            : undefined,
    };
}

/**
 * Signs the JWT assertion a service account exchanges for an access token.
 *
 * This is the OAuth 2.0 "JWT bearer" flow described in RFC 7523; the token
 * endpoint verifies the signature against the `client_email`'s public key, so
 * no client secret is involved and the key file never leaves the machine.
 *
 * @param key - The service account to sign as.
 * @param scope - The OAuth scopes to request.
 * @param audience - Token endpoint the assertion is sent to.
 * @param issuedAt - Seconds since the epoch; the assertion lasts one hour.
 * @returns The compact JWS, ready to be sent as `assertion`.
 * @throws Error when `private_key` is not an RSA private key.
 */
export function createServiceAccountAssertion(
    key: ServiceAccountKey,
    scope: string,
    audience: string,
    issuedAt: number,
): string {
    const header = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
    const payload = base64Url(JSON.stringify({
        iss: key.client_email,
        scope,
        aud: audience,
        iat: issuedAt,
        exp: issuedAt + ASSERTION_LIFETIME_SECONDS,
    }));

    let signature: Buffer;
    try {
        signature = createSign("RSA-SHA256")
            .update(`${header}.${payload}`)
            .sign(key.private_key);
    } catch {
        throw new Error('The Google service-account key has an unusable "private_key".');
    }

    return `${header}.${payload}.${base64Url(signature)}`;
}

/** Base64url without padding, as JWS requires. */
function base64Url(value: string | Buffer): string {
    const buffer = typeof value === "string" ? Buffer.from(value, "utf8") : value;

    return buffer.toString("base64url");
}
