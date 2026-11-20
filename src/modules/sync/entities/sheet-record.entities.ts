import { BaseEntity, Property, getPrismaInstance } from "@didactika/prisma-entity";
import type { ISheetRecord } from "../../../types/sync/sheet-record.types";

export interface ISyncLog {
    id?: number;
    sheetName: string;
    action: string;
    recordKey: string;
    changes?: Record<string, unknown> | null;
    readonly createdAt?: Date;
}

export class AsignRecordEntity extends BaseEntity<ISheetRecord> implements ISheetRecord {
    public static override get model() {
        return getPrismaInstance().asignRecord;
    }

    public declare readonly id?: ISheetRecord["id"];
    @Property() declare recordKey: ISheetRecord["recordKey"];
    @Property() declare rowData: ISheetRecord["rowData"];
    @Property() declare isActive: ISheetRecord["isActive"];
    public declare readonly createdAt?: ISheetRecord["createdAt"];
    public declare readonly updatedAt?: ISheetRecord["updatedAt"];

    public constructor(data: ISheetRecord) {
        super(data);
    }
}

export class Fp092RecordEntity extends BaseEntity<ISheetRecord> implements ISheetRecord {
    public static override get model() {
        return getPrismaInstance().fp092Record;
    }

    public declare readonly id?: ISheetRecord["id"];
    @Property() declare recordKey: ISheetRecord["recordKey"];
    @Property() declare rowData: ISheetRecord["rowData"];
    @Property() declare isActive: ISheetRecord["isActive"];
    public declare readonly createdAt?: ISheetRecord["createdAt"];
    public declare readonly updatedAt?: ISheetRecord["updatedAt"];

    public constructor(data: ISheetRecord) {
        super(data);
    }
}

export class CoordinadoresRecordEntity extends BaseEntity<ISheetRecord> implements ISheetRecord {
    public static override get model() {
        return getPrismaInstance().coordinadoresRecord;
    }

    public declare readonly id?: ISheetRecord["id"];
    @Property() declare recordKey: ISheetRecord["recordKey"];
    @Property() declare rowData: ISheetRecord["rowData"];
    @Property() declare isActive: ISheetRecord["isActive"];
    public declare readonly createdAt?: ISheetRecord["createdAt"];
    public declare readonly updatedAt?: ISheetRecord["updatedAt"];

    public constructor(data: ISheetRecord) {
        super(data);
    }
}

export class CaiCaaRecordEntity extends BaseEntity<ISheetRecord> implements ISheetRecord {
    public static override get model() {
        return getPrismaInstance().caiCaaRecord;
    }

    public declare readonly id?: ISheetRecord["id"];
    @Property() declare recordKey: ISheetRecord["recordKey"];
    @Property() declare rowData: ISheetRecord["rowData"];
    @Property() declare isActive: ISheetRecord["isActive"];
    public declare readonly createdAt?: ISheetRecord["createdAt"];
    public declare readonly updatedAt?: ISheetRecord["updatedAt"];

    public constructor(data: ISheetRecord) {
        super(data);
    }
}

export class SyncLogEntity extends BaseEntity<ISyncLog> implements ISyncLog {
    public static override get model() {
        return getPrismaInstance().syncLog;
    }

    public declare readonly id?: ISyncLog["id"];
    @Property() declare sheetName: ISyncLog["sheetName"];
    @Property() declare action: ISyncLog["action"];
    @Property() declare recordKey: ISyncLog["recordKey"];
    @Property() declare changes?: ISyncLog["changes"];
    public declare readonly createdAt?: ISyncLog["createdAt"];

    public constructor(data: ISyncLog) {
        super(data);
    }
}
