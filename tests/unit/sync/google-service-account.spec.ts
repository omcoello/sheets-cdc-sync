import { createVerify, generateKeyPairSync } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
    createServiceAccountAssertion,
    parseServiceAccountKey,
} from "../../../src/modules/sync/google-service-account.utils";

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });

const VALID = JSON.stringify({
    type: "service_account",
    client_email: "sync@project.iam.gserviceaccount.com",
    private_key: privateKey.export({ type: "pkcs8", format: "pem" }).toString(),
    token_uri: "https://oauth2.googleapis.com/token",
});

function decode(part: string): Record<string, unknown> {
    return JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as Record<string, unknown>;
}

describe("parseServiceAccountKey", () => {
    it("keeps the fields needed to sign a token request", () => {
        const key = parseServiceAccountKey(VALID);

        expect(key.client_email).toBe("sync@project.iam.gserviceaccount.com");
        expect(key.token_uri).toBe("https://oauth2.googleapis.com/token");
        expect(key.private_key).toContain("BEGIN PRIVATE KEY");
    });

    it("refuses a file that is not JSON", () => {
        expect(() => parseServiceAccountKey("not json")).toThrowError(/not valid JSON/);
    });

    it("names the field a key file is missing", () => {
        const withoutEmail = JSON.parse(VALID) as Record<string, unknown>;
        delete withoutEmail.client_email;

        expect(() => parseServiceAccountKey(JSON.stringify(withoutEmail)))
            .toThrowError(/client_email/);
    });
});

describe("createServiceAccountAssertion", () => {
    it("signs a JWT the token endpoint can verify", () => {
        const key = parseServiceAccountKey(VALID);
        const assertion = createServiceAccountAssertion(
            key,
            "https://www.googleapis.com/auth/spreadsheets.readonly",
            "https://oauth2.googleapis.com/token",
            1_700_000_000,
        );

        const [header, payload, signature] = assertion.split(".");

        expect(decode(header)).toEqual({ alg: "RS256", typ: "JWT" });
        expect(decode(payload)).toEqual({
            iss: "sync@project.iam.gserviceaccount.com",
            scope: "https://www.googleapis.com/auth/spreadsheets.readonly",
            aud: "https://oauth2.googleapis.com/token",
            iat: 1_700_000_000,
            exp: 1_700_003_600,
        });
        expect(
            createVerify("RSA-SHA256")
                .update(`${header}.${payload}`)
                .verify(publicKey, Buffer.from(signature, "base64url")),
        ).toBe(true);
    });

    it("refuses a key that is not a usable private key", () => {
        expect(() => createServiceAccountAssertion(
            { client_email: "sync@example.com", private_key: "not a key" },
            "scope",
            "https://oauth2.googleapis.com/token",
            1_700_000_000,
        )).toThrowError(/unusable/);
    });
});
