import { Injectable } from "@nestjs/common";
import { ProcessType } from "@prisma/client";
import type { ProcessDetailsByType } from "../../types/queue/process-details.types";
import type {
    ProcessIdentity,
    ProcessIdentityReader,
    ProcessIdentityReaders,
    ProcessIdentityResolver,
} from "../../types/queue/process-identity.types";

/**
 * What makes two pieces of work the same, kind by kind.
 *
 * The only file in the queue that knows the process types of this service. Each
 * kind reads its own payload, so a field means the same thing wherever it is
 * read and a kind that carries a list can say that the list is part of what it
 * is: two pieces of work about different records are different work, however
 * much else their payloads have in common.
 */
@Injectable()
export class ProcessIdentityRegistry implements ProcessIdentityResolver {
    /** The identifying values of each kind of work, read from its payload. */
    private static readonly READERS: ProcessIdentityReaders = {
        /** `reason` is not read: two reasons to process the same example are one piece of work. */
        [ProcessType.EXAMPLE_PROCESS]: ({ exampleUuid }) => [exampleUuid],

        [ProcessType.RETENTION_CLEANUP]: ({ target }) => [target],
    };

    /**
     * The identity of one piece of work.
     *
     * @param type - Kind of work.
     * @param details - Its payload.
     * @returns The identifying values of that kind.
     */
    public identityOf<T extends ProcessType>(
        type: T,
        details: ProcessDetailsByType[T],
    ): ProcessIdentity {
        const reader = ProcessIdentityRegistry.READERS[type] as ProcessIdentityReader<T>;

        return reader(details);
    }
}
