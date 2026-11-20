import { BaseEntity, Property, getPrismaInstance } from "@didactika/prisma-entity";
import type { IWebserviceLog } from "../../../types/observability/webservice-log.interface";

/** One recorded call to a remote web service. */
export default class WebserviceLogEntity
    extends BaseEntity<IWebserviceLog>
    implements IWebserviceLog {
    /** The Prisma delegate this entity reads and writes through. */
    public static override get model() {
        return getPrismaInstance().webserviceLog;
    }

    public declare readonly id?: IWebserviceLog["id"];

    @Property() declare webserviceName: IWebserviceLog["webserviceName"];
    @Property() declare status: IWebserviceLog["status"];
    @Property() declare details?: IWebserviceLog["details"];

    public declare readonly createdAt?: IWebserviceLog["createdAt"];
    public declare readonly updatedAt?: IWebserviceLog["updatedAt"];

    public constructor(data: IWebserviceLog) {
        super(data);
    }
}
