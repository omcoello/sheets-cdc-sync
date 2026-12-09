import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import {
    createServiceAccountAssertion,
    parseServiceAccountKey,
    type ServiceAccountKey,
} from "./google-service-account.utils";

/** The only scope this service needs: read spreadsheet values. */
const SHEETS_READONLY_SCOPE = "https://www.googleapis.com/auth/spreadsheets.readonly";

const SHEETS_API_URL = "https://sheets.googleapis.com/v4/spreadsheets";

const DEFAULT_TOKEN_URI = "https://oauth2.googleapis.com/token";

/** How long before expiry a cached token is replaced, in seconds. */
const TOKEN_EXPIRY_MARGIN_SECONDS = 60;

/** What Google reports when it omits `expires_in`; assertions live an hour. */
const DEFAULT_TOKEN_LIFETIME_SECONDS = 60 * 60;

interface SpreadsheetMetadata {
    sheets?: Array<{
        properties?: {
            sheetId?: number;
            title?: string;
        };
    }>;
}

interface SheetValuesResponse {
    values?: string[][];
}

interface TokenResponse {
    access_token?: string;
    expires_in?: number;
    error?: string;
    error_description?: string;
}

/**
 * Reads tabs from a Google spreadsheet as a service account.
 *
 * The public surface is deliberately small: {@link getSheetValues} takes the
 * spreadsheet id and the tab's `gid` — which is what the sync configuration
 * stores — and returns the tab's cells as rows. Values are requested with
 * `FORMATTED_VALUE` so numbers and dates read exactly as they did from the CSV
 * export this replaced.
 *
 * The key is read lazily, so the service starts without it and only the sync
 * run that needs Google reports the problem. The access token and the
 * gid-to-title mapping are cached for the life of the process.
 */
@Injectable()
export class GoogleSheetsClient {
    private readonly logger = new Logger(GoogleSheetsClient.name);

    private key?: ServiceAccountKey;

    private accessToken?: { value: string; expiresAt: number };

    private readonly titlesByTab = new Map<string, string>();

    public constructor(private readonly config: ConfigService) {}

    /**
     * Reads every cell of a tab.
     *
     * @param spreadsheetId - Id from the spreadsheet URL.
     * @param gid - Numeric tab id from the tab's URL (`#gid=...`).
     * @returns Rows of formatted cell values; Google omits trailing empty cells.
     * @throws Error when the key, the tab or the read itself fails.
     */
    public async getSheetValues(spreadsheetId: string, gid: string): Promise<string[][]> {
        const title = await this.resolveTitle(spreadsheetId, gid);
        // A quoted sheet name with no cell range means "all values on that tab".
        const range = `'${title.replace(/'/g, "''")}'`;
        const response = await this.request<SheetValuesResponse>(
            `${SHEETS_API_URL}/${encodeURIComponent(spreadsheetId)}/values/`
            + `${encodeURIComponent(range)}?valueRenderOption=FORMATTED_VALUE`
            + "&majorDimension=ROWS&fields=values",
        );

        return response.values ?? [];
    }

    /** Finds a tab's title from its `gid`, once per process per tab. */
    private async resolveTitle(spreadsheetId: string, gid: string): Promise<string> {
        const cacheKey = `${spreadsheetId}:${gid}`;
        const cached = this.titlesByTab.get(cacheKey);
        if (cached) return cached;

        const metadata = await this.request<SpreadsheetMetadata>(
            `${SHEETS_API_URL}/${encodeURIComponent(spreadsheetId)}`
            + "?fields=sheets.properties(sheetId,title)",
        );
        const tab = metadata.sheets?.find((sheet) => String(sheet.properties?.sheetId) === gid);
        const title = tab?.properties?.title;

        if (!title) {
            throw new Error(`The spreadsheet has no tab with gid ${gid}.`);
        }

        this.titlesByTab.set(cacheKey, title);
        return title;
    }

    /** Performs an authenticated Sheets API call and parses its JSON body. */
    private async request<T>(url: string): Promise<T> {
        const token = await this.getAccessToken();
        const response = await fetch(url, {
            headers: { Authorization: `Bearer ${token}` },
        });
        const body = await response.text();

        if (!response.ok) {
            throw new Error(
                `Google Sheets request failed: HTTP ${response.status}`
                + `${body ? ` (${body.slice(0, 300)})` : ""}`,
            );
        }

        try {
            return JSON.parse(body) as T;
        } catch {
            throw new Error("Google Sheets returned a response that is not JSON.");
        }
    }

    /** Returns a cached access token, minting a new one when it is near expiry. */
    private async getAccessToken(): Promise<string> {
        const now = Math.floor(Date.now() / 1000);
        if (this.accessToken && this.accessToken.expiresAt - TOKEN_EXPIRY_MARGIN_SECONDS > now) {
            return this.accessToken.value;
        }

        const key = await this.loadKey();
        const tokenUri = key.token_uri ?? DEFAULT_TOKEN_URI;
        const assertion = createServiceAccountAssertion(key, SHEETS_READONLY_SCOPE, tokenUri, now);

        const response = await fetch(tokenUri, {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({
                grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
                assertion,
            }),
        });
        const body = await response.text();
        const parsed = parseTokenResponse(body);
        const tokenValue = parsed.access_token;

        if (!response.ok || !tokenValue) {
            const detail = parsed.error_description ?? parsed.error ?? body.slice(0, 300);
            throw new Error(
                `Google rejected the service account ${key.client_email}: HTTP ${response.status}`
                + `${detail ? ` (${detail})` : ""}. `
                + "Check that the spreadsheet is shared with that address.",
            );
        }

        const accessToken = {
            value: tokenValue,
            expiresAt: now + (parsed.expires_in ?? DEFAULT_TOKEN_LIFETIME_SECONDS),
        };
        this.accessToken = accessToken;
        this.logger.log(`Read a Google access token for ${key.client_email}.`);

        return accessToken.value;
    }

    /** Reads the key file once and keeps the parsed key for the process. */
    private async loadKey(): Promise<ServiceAccountKey> {
        if (this.key) return this.key;

        const configured = this.config.getOrThrow<string>("GOOGLE_SERVICE_ACCOUNT_FILE");
        const path = resolve(process.cwd(), configured);

        let raw: string;
        try {
            raw = await readFile(path, "utf8");
        } catch(error) {
            throw new Error(
                `Cannot read the Google service-account key at ${path}. `
                + "Download the key from Google Cloud and save it there, "
                + "or set GOOGLE_SERVICE_ACCOUNT_FILE to its path.",
            );
        }

        const key = parseServiceAccountKey(raw);
        this.key = key;
        this.logger.log(`Reading sheets as service account ${key.client_email}.`);

        return key;
    }
}

/** Reads a token endpoint response, treating malformed bodies as empty. */
function parseTokenResponse(body: string): TokenResponse {
    try {
        return JSON.parse(body) as TokenResponse;
    } catch {
        return {};
    }
}
