import { BaseEntity, Property, getPrismaInstance } from "@didactika/prisma-entity";
import type {
    CaiCaaRoleName,
    ISheetRecord,
} from "../../../types/sync/sheet-record.types";

export interface ISyncLog {
    id?: number;
    sheetName: string;
    action: string;
    recordKey: string;
    changes?: Record<string, unknown> | null;
    readonly createdAt?: Date;
}

export interface IArea {
    id?: number;
    code: string;
}

export interface ITeacher {
    id?: number;
    name: string;
}

export interface IRole {
    id?: number;
    name: CaiCaaRoleName;
}

export interface ICaiCaa {
    id?: number;
    areaId: number;
    roleId: number;
    teacherId: number;
    readonly createdAt?: Date;
    readonly updatedAt?: Date;
}

export interface ICourse {
    id?: number;
    code: string;
    name: string | null;
    areaId: number;
    readonly createdAt?: Date;
    readonly updatedAt?: Date;
}

export interface ICourseCoordinatorRole {
    id?: number;
    name: string;
}

export interface ICourseCoordinator {
    id?: number;
    courseId: number;
    roleId: number;
    teacherId: number;
    readonly createdAt?: Date;
    readonly updatedAt?: Date;
}

export class AsignRecordEntity extends BaseEntity<ISheetRecord> implements ISheetRecord {
    public static override get model() {
        return getPrismaInstance().asignRecord;
    }

    public declare readonly id?: ISheetRecord["id"];
    @Property() declare recordKey: ISheetRecord["recordKey"];
    @Property() declare rowData: ISheetRecord["rowData"];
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
    public declare readonly createdAt?: ISheetRecord["createdAt"];
    public declare readonly updatedAt?: ISheetRecord["updatedAt"];

    public constructor(data: ISheetRecord) {
        super(data);
    }
}

export class AreaEntity extends BaseEntity<IArea> implements IArea {
    public static override get model() {
        return getPrismaInstance().area;
    }

    public declare readonly id?: IArea["id"];
    @Property() declare code: IArea["code"];

    public constructor(data: IArea) {
        super(data);
    }
}

export class TeacherEntity extends BaseEntity<ITeacher> implements ITeacher {
    public static override get model() {
        return getPrismaInstance().teacher;
    }

    public declare readonly id?: ITeacher["id"];
    @Property() declare name: ITeacher["name"];

    public constructor(data: ITeacher) {
        super(data);
    }
}

export class RoleEntity extends BaseEntity<IRole> implements IRole {
    public static override get model() {
        return getPrismaInstance().role;
    }

    public declare readonly id?: IRole["id"];
    @Property() declare name: IRole["name"];

    public constructor(data: IRole) {
        super(data);
    }
}

export class CaiCaaEntity extends BaseEntity<ICaiCaa> implements ICaiCaa {
    public static override get model() {
        return getPrismaInstance().caiCaa;
    }

    public declare readonly id?: ICaiCaa["id"];
    @Property() declare areaId: ICaiCaa["areaId"];
    @Property() declare roleId: ICaiCaa["roleId"];
    @Property() declare teacherId: ICaiCaa["teacherId"];
    public declare readonly createdAt?: ICaiCaa["createdAt"];
    public declare readonly updatedAt?: ICaiCaa["updatedAt"];

    public constructor(data: ICaiCaa) {
        super(data);
    }
}

export class CourseEntity extends BaseEntity<ICourse> implements ICourse {
    public static override get model() {
        return getPrismaInstance().course;
    }

    public declare readonly id?: ICourse["id"];
    @Property() declare code: ICourse["code"];
    @Property() declare name: ICourse["name"];
    @Property() declare areaId: ICourse["areaId"];
    public declare readonly createdAt?: ICourse["createdAt"];
    public declare readonly updatedAt?: ICourse["updatedAt"];

    public constructor(data: ICourse) {
        super(data);
    }
}

export class CourseCoordinatorRoleEntity
    extends BaseEntity<ICourseCoordinatorRole>
    implements ICourseCoordinatorRole
{
    public static override get model() {
        return getPrismaInstance().courseCoordinatorRole;
    }

    public declare readonly id?: ICourseCoordinatorRole["id"];
    @Property() declare name: ICourseCoordinatorRole["name"];

    public constructor(data: ICourseCoordinatorRole) {
        super(data);
    }
}

export class CourseCoordinatorEntity
    extends BaseEntity<ICourseCoordinator>
    implements ICourseCoordinator
{
    public static override get model() {
        return getPrismaInstance().courseCoordinator;
    }

    public declare readonly id?: ICourseCoordinator["id"];
    @Property() declare courseId: ICourseCoordinator["courseId"];
    @Property() declare roleId: ICourseCoordinator["roleId"];
    @Property() declare teacherId: ICourseCoordinator["teacherId"];
    public declare readonly createdAt?: ICourseCoordinator["createdAt"];
    public declare readonly updatedAt?: ICourseCoordinator["updatedAt"];

    public constructor(data: ICourseCoordinator) {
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
