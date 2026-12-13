import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it } from "vitest";

import API_ENDPOINTS from "../../../constants/apiEndPoints";

import { server } from "../../../tests/mocks/server";
import { updateTicket } from "../../productBacklog/productBacklogApi";
import { backlogTickets } from "../../productBacklog/tests/productBacklog.fixtures";
import {
    capacityFixtures,
    sprintFixtures,
    sprintPayloadFixture,
    teamFixtures,
} from "./sprintPlanning.fixtures";
import { createSprintPlanningHandlers } from "./sprintPlanning.handlers";
import {
    createSprint,
    deleteSprint,
    getSprintPlanningData,
    getSprints,
    updateSprint,
} from "../sprintPlanningApi";

describe("sprintPlanningApi", () => {
    beforeEach(() => {
        server.resetHandlers();
        server.use(
            ...createSprintPlanningHandlers({
                teams: teamFixtures,
                capacities: capacityFixtures,
            })
        );
    });

    it("fetches the sprint list", async () => {
        await expect(getSprints()).resolves.toEqual(sprintFixtures);
    });

    it("creates a sprint", async () => {
        const createdSprint = await createSprint(sprintPayloadFixture);

        expect(createdSprint).toEqual({
            id: 8,
            ...sprintPayloadFixture,
            status: "Planning",
        });
    });

    it("updates a sprint", async () => {
        const updatedSprint = await updateSprint(5, {
            ...sprintPayloadFixture,
            name: "Sprint 5 updated",
        });

        expect(updatedSprint).toEqual({
            ...sprintFixtures[2],
            ...sprintPayloadFixture,
            name: "Sprint 5 updated",
        });
    });

    it("deletes a sprint from the sprint list", async () => {
        await deleteSprint(5);

        await expect(getSprints()).resolves.toEqual(
            sprintFixtures.filter((sprint) => sprint.id !== 5)
        );
    });

    it("loads backlog tickets, teams, and sprint capacities", async () => {
        const planningData = await getSprintPlanningData(5);

        expect(planningData.tickets).toEqual(backlogTickets);
        expect(planningData.plannedTickets).toEqual([]);
        expect(planningData.teams).toEqual([
            {
                id: 1,
                name: "Platform",
                description: "",
                is_active: true,
                capacity_points: 30,
            },
            {
                id: 2,
                name: "Integration",
                description: "",
                is_active: true,
                capacity_points: 25,
            },
        ]);
    });

    it("loads only the teams of the chosen sprint", async () => {
        let requestedSprint: string | null = null;
        server.use(
            http.get(API_ENDPOINTS.TEAMS, ({ request }) => {
                requestedSprint = new URL(request.url).searchParams.get("sprint");
                return HttpResponse.json([teamFixtures[0]]);
            })
        );

        const planningData = await getSprintPlanningData(5);

        expect(requestedSprint).toBe("5");
        expect(planningData.teams.map(({ id }) => id)).toEqual([1]);
    });

    it("moves a ticket into a sprint and reloads it from that sprint", async () => {
        const [ticket] = backlogTickets;

        await expect(updateTicket(ticket.id, { sprint: 5 })).resolves.toMatchObject({
            id: ticket.id,
            sprint: 5,
        });

        const planningData = await getSprintPlanningData(5);
        expect(planningData.tickets.map(({ id }) => id)).not.toContain(ticket.id);
        expect(planningData.plannedTickets.map(({ id }) => id)).toContain(ticket.id);
    });
});
