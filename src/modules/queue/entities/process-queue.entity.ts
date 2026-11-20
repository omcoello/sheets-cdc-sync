import { BaseEntity, Property, getPrismaInstance } from "@didactika/prisma-entity";
import type { IProcessQueue } from "../../../types/queue/process-queue.interface";

/**
 * A unit of background work, as the entity library sees it.
 *
 * Reading goes through here. Writing goes through `ProcessQueueService`, which
 * owns every statement that touches the table: queueing has to be one statement
 * to be safe between replicas, and claiming has to be raw SQL.
 *
 * The model is resolved through the library rather than captured at import time
 * so it uses the client the application configured, which is the one Nest owns.
 */
export default class ProcessQueueEntity
    extends BaseEntity<IProcessQueue>
    implements IProcessQueue {
    /** The Prisma delegate this entity reads and writes through. */
    public static override get model() {
        return getPrismaInstance().processQueue;
    }

    public declare readonly id?: IProcessQueue["id"];

    @Property() declare type: IProcessQueue["type"];
    @Property() declare status: IProcessQueue["status"];
    @Property() declare details: IProcessQueue["details"];
    @Property() declare priority?: IProcessQueue["priority"];
    @Property() declare attempts?: IProcessQueue["attempts"];
    @Property() declare dedupeKey?: IProcessQueue["dedupeKey"];
    @Property() declare availableAt?: IProcessQueue["availableAt"];
    @Property() declare lockedBy?: IProcessQueue["lockedBy"];
    @Property() declare lockedAt?: IProcessQueue["lockedAt"];
    @Property() declare lastError?: IProcessQueue["lastError"];

    public declare readonly createdAt?: IProcessQueue["createdAt"];
    public declare readonly updatedAt?: IProcessQueue["updatedAt"];

    public constructor(data: IProcessQueue) {
        super(data);
    }
}
