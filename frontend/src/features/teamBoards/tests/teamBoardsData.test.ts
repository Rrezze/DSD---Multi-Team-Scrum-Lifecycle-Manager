import { describe, expect, it } from "vitest";
import { mapApiSprintToBoardSprint } from "../teamBoardsData";
import { sprintsFixture } from "./teamBoards.fixtures";

describe("teamBoardsData", () => {
    it("formats the sprint date range and derives state from its dates", () => {
        expect(
            mapApiSprintToBoardSprint(
                sprintsFixture[0],
                new Date("2026-11-20T12:00:00Z")
            )
        ).toMatchObject({
            startDate: "16/11",
            endDate: "29/11/2026",
            state: "ACTIVE",
        });

        expect(
            mapApiSprintToBoardSprint(
                sprintsFixture[0],
                new Date("2026-11-10T12:00:00Z")
            ).state
        ).toBe("PLANNING");

        expect(
            mapApiSprintToBoardSprint(
                sprintsFixture[0],
                new Date("2026-11-30T12:00:00Z")
            ).state
        ).toBe("COMPLETED");
    });
});
