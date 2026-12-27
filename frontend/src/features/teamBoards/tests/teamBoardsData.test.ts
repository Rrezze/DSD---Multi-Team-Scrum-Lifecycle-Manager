import { describe, expect, it } from "vitest";
import { mapApiSprintToBoardSprint, mapApiTicketToBoardTicket } from "../teamBoardsData";
import {
    sprintsFixture,
    teamsFixture,
    ticketsFixture,
    usersFixture,
} from "./teamBoards.fixtures";

describe("teamBoardsData", () => {
    it("formats the sprint date range and maps the backend status to the board state", () => {
        expect(
            mapApiSprintToBoardSprint({ ...sprintsFixture[0], status: "Active" })
        ).toMatchObject({
            startDate: "16/11/2026",
            endDate: "29/11/2026",
            state: "Active",
        });

        expect(
            mapApiSprintToBoardSprint({ ...sprintsFixture[0], status: "Planning" }).state
        ).toBe("Planning");

        expect(
            mapApiSprintToBoardSprint({ ...sprintsFixture[0], status: "Finished" }).state
        ).toBe("Finished");
    });

    it("maps the completed version ID into the board ticket model", () => {
        const ticket = mapApiTicketToBoardTicket(
            { ...ticketsFixture[8], completed_in_version_name: "Spring Release" },
            teamsFixture,
            usersFixture
        );

        expect(ticket.completedInVersionName).toBe("Spring Release");
    });
});