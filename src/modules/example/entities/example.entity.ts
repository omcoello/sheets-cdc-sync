import { BaseEntity, Property, getPrismaInstance } from "@didactika/prisma-entity";
import type { IExample } from "../../../types/example/entities/example.interface";

/**
 * One example record, as the entity library sees it.
 *
 * The template for an entity: one per Prisma model, the delegate resolved
 * through the library rather than captured at import time so it is the client
 * Nest owns, `@Property()` on every writable column, and the columns the
 * database owns declared readonly.
 */
export default class ExampleEntity extends BaseEntity<IExample> implements IExample {
    /** The Prisma delegate this entity reads and writes through. */
    public static override get model() {
        return getPrismaInstance().example;
    }

    public declare readonly id?: IExample["id"];

    @Property() declare uuid: IExample["uuid"];
    @Property() declare name: IExample["name"];
    @Property() declare sourceUpdatedAt: IExample["sourceUpdatedAt"];
    @Property() declare processedAt?: IExample["processedAt"];

    public declare readonly createdAt?: IExample["createdAt"];
    public declare readonly updatedAt?: IExample["updatedAt"];

    public constructor(data: IExample) {
        super(data);
    }
}
