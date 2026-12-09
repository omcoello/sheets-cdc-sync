import { describe, expect, it } from "vitest";
import { parseSheetValues } from "../../../src/modules/sync/sheet-csv.utils";

describe("parseSheetValues", () => {
    it("keys rows by the header row and keeps empty cells null", () => {
        const rows = parseSheetValues([
            ["Área", "Rol", "Teacher"],
            ["AU", "CAI", "Santiago Brie"],
            ["AU", "CAA"],
            ["", "", ""],
        ]);

        expect(rows).toEqual([
            { "Área": "AU", Rol: "CAI", Teacher: "Santiago Brie" },
            { "Área": "AU", Rol: "CAA", Teacher: null },
        ]);
    });

    it("reads the header from the configured row", () => {
        const rows = parseSheetValues([
            ["title"],
            ["Código", "Nombre"],
            ["C1", "Course"],
        ], 1);

        expect(rows).toEqual([{ Código: "C1", Nombre: "Course" }]);
    });

    it("returns nothing when the header row is past the end", () => {
        expect(parseSheetValues([["only"]], 3)).toEqual([]);
        expect(parseSheetValues([], 0)).toEqual([]);
    });

    it("skips a header with no name rather than a column", () => {
        const rows = parseSheetValues([
            ["Código", "", "Nombre"],
            ["C1", "ignored", "Course"],
        ]);

        expect(rows).toEqual([{ Código: "C1", Nombre: "Course" }]);
    });
});
