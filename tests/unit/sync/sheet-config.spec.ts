import { describe, expect, it } from "vitest";
import { buildCaiCaaRows, buildCourseRows } from "../../../src/modules/sync/sheet-config";
import { CAI_CAA_ROLES } from "../../../src/types/sync/sheet-record.types";

describe("buildCaiCaaRows", () => {
    it("keeps all four canonical roles for every area, even when unassigned", () => {
        const snapshots = buildCaiCaaRows([
            { "Área": "AU", Rol: "CAI", "Santiago Brie": "X", "Carla Fava": "" },
            { "Área": "AU", Rol: "Apoyo a CAI", "Pablo Olinik": "x" },
        ]);

        expect(snapshots).toHaveLength(1);
        expect(snapshots[0].code).toBe("AU");
        expect(snapshots[0].roles.map((entry) => entry.role)).toEqual([...CAI_CAA_ROLES]);
        expect(snapshots[0].roles.find((entry) => entry.role === "CAI")?.teachers).toEqual([
            "Santiago Brie",
        ]);
        expect(snapshots[0].roles.find((entry) => entry.role === "CAA")?.teachers).toEqual([]);
    });

    it("normalizes role spelling and ignores unknown roles", () => {
        const snapshots = buildCaiCaaRows([
            { "Área": "M", Rol: "Apoyo CAI", "Teacher A": "X" },
            { "Área": "M", Rol: "Otro", "Teacher B": "X" },
        ]);

        const apoyo = snapshots[0].roles.find((entry) => entry.role === "Apoyo a CAI");
        expect(apoyo?.teachers).toEqual(["Teacher A"]);
        expect(snapshots[0].roles.every((entry) => entry.teachers.length <= 1)).toBe(true);
    });
});

describe("buildCourseRows", () => {
    it("turns coordinator columns into (role, teacher) pairs and skips empty cells", () => {
        const snapshots = buildCourseRows([
            {
                "Área": "AU",
                Nombre: "Gestión de Proyectos de Arquitectura y Urbanismo",
                Código: "AUCGPAU###2016-FNBR",
                "Coordinador 1": "Roberto Álvarez",
                "Coordinador 2": "Santiago Brie",
                "Coordinador 3": null,
                CoordinadorAdicionalNoVisible: "Carla Fava",
            },
        ]);

        expect(snapshots).toEqual([
            {
                code: "AUCGPAU###2016-FNBR",
                name: "Gestión de Proyectos de Arquitectura y Urbanismo",
                areaCode: "AU",
                coordinators: [
                    { role: "Coordinador 1", teacher: "Roberto Álvarez" },
                    { role: "Coordinador 2", teacher: "Santiago Brie" },
                    { role: "CoordinadorAdicionalNoVisible", teacher: "Carla Fava" },
                ],
            },
        ]);
    });

    it("recognizes the legacy English invisible-coordinator column", () => {
        const snapshots = buildCourseRows([
            {
                "Área": "AU",
                Código: "COURSE-1",
                AdditionalInvisibleCoordinator: "Carla Fava",
            },
        ]);

        expect(snapshots[0].coordinators).toEqual([
            { role: "AdditionalInvisibleCoordinator", teacher: "Carla Fava" },
        ]);
        expect(snapshots[0].name).toBeNull();
    });
});
