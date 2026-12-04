import { describe, expect, it } from "vitest";
import { mapApiSprintToBoardSprint } from "../teamBoardsData";
import { sprintsFixture } from "./teamBoards.fixtures";

describe("teamBoardsData", () => {
    it("formats the sprint date range and maps the backend status to the board state", () => {
        expect(
            mapApiSprintToBoardSprint({ ...sprintsFixture[0], status: "Active" })
        ).toMatchObject({
            startDate: "16/11/2026",
            endDate: "29/11/2026",
            state: "ACTIVE",
        });

        expect(
            mapApiSprintToBoardSprint({ ...sprintsFixture[0], status: "Planning" }).state
        ).toBe("PLANNING");

        expect(
            mapApiSprintToBoardSprint({ ...sprintsFixture[0], status: "Finished" }).state
        ).toBe("COMPLETED");
    });
});