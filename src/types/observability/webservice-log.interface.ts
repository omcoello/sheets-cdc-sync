import type { JobWebServiceStatus } from "@prisma/client";
import type { JsonValue } from "@prisma/client/runtime/library";

/** One recorded call to a remote web service. */
export interface IWebserviceLog {
    id?: number;
    webserviceName: string;
    status: JobWebServiceStatus;
    /**
     * Typed as the union so a caller hands over a well formed context while the
     * column stays plain JSON, which is what the Prisma delegate expects.
     */
    details?: Record<string, unknown> | JsonValue | null;
    readonly createdAt?: Date;
    readonly updatedAt?: Date;
}

/** What a call is about, carried into the log alongside its outcome. */
export interface WebserviceCallContext {
    [key: string]: unknown;
}
