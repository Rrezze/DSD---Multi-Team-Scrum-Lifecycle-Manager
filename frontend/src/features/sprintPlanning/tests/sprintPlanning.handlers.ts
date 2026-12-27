import { http, HttpResponse } from "msw";

import API_ENDPOINTS from "../../../constants/apiEndPoints";
import type {
    BacklogTicket,
    PriorityLevel,
} from "../../productBacklog/productBacklogTypes";
import type { ApiMembership, ApiTeam, ApiTeamCapacity } from "../../teams/teamsApi";
import type { ApiSprint, SprintPayload } from "../sprintPlanningTypes";
import { backlogTickets, sprintFixtures } from "./sprintPlanning.fixtures";

interface SprintPlanningHandlerOptions {
    sprints?: ApiSprint[];
    teams?: ApiTeam[];
    capacities?: ApiTeamCapacity[];
    tickets?: BacklogTicket[];
    memberships?: ApiMembership[];
    userTeamsBySprint?: Record<number, number | null>;
    onTicketPatch?: (
        ticketId: number,
        payload: { sprint?: number | null; teams?: number[]; priority_level?: PriorityLevel }
    ) => void;
}

export function createSprintPlanningHandlers({
    sprints: initialSprints = sprintFixtures,
    teams = [],
    capacities = [],
    tickets: initialTickets = backlogTickets,
    memberships = [],
    userTeamsBySprint = {},
    onTicketPatch,
}: SprintPlanningHandlerOptions = {}) {
    let sprints = initialSprints.map((sprint) => ({ ...sprint }));
    let tickets = initialTickets.map((ticket) => ({ ...ticket }));

    return [
        http.get(API_ENDPOINTS.SPRINTS, () => HttpResponse.json(sprints)),
        http.post(API_ENDPOINTS.SPRINTS, async ({ request }) => {
            const payload = await request.json() as SprintPayload;
            const nextId = Math.max(0, ...sprints.map((sprint) => sprint.id)) + 1;
            const createdSprint: ApiSprint = { id: nextId, ...payload, status: "Planning" };
            sprints = [...sprints, createdSprint];
            return HttpResponse.json(createdSprint, { status: 201 });
        }),
        http.patch("/api/sprints/:sprintId/", async ({ params, request }) => {
            const sprintId = Number(params.sprintId);
            const existingSprint = sprints.find((sprint) => sprint.id === sprintId);
            if (!existingSprint) {
                return HttpResponse.json({ detail: "Sprint not found." }, { status: 404 });
            }

            const payload = await request.json() as Partial<SprintPayload>;
            const updatedSprint = { ...existingSprint, ...payload };
            sprints = sprints.map((sprint) =>
                sprint.id === sprintId ? updatedSprint : sprint
            );
            return HttpResponse.json(updatedSprint);
        }),
        http.delete("/api/sprints/:sprintId/", ({ params }) => {
            const sprintId = Number(params.sprintId);
            if (!sprints.some((sprint) => sprint.id === sprintId)) {
                return HttpResponse.json({ detail: "Sprint not found." }, { status: 404 });
            }

            sprints = sprints.filter((sprint) => sprint.id !== sprintId);
            tickets = tickets.map((ticket) =>
                ticket.sprint === sprintId ? { ...ticket, sprint: null } : ticket
            );
            return new HttpResponse(null, { status: 204 });
        }),
        http.get(API_ENDPOINTS.TICKETS, ({ request }) => {
            const params = new URL(request.url).searchParams;
            const sprintId = params.get("sprint");
            const done = params.get("done");
            const types = params.get("type")?.split(",");
            const statuses = params.get("status")?.split(",");
            const priorities = params.get("priority_level")?.split(",");
            const search = params.get("search")?.toLowerCase();
            const pointsMin = params.get("points_min");
            const pointsMax = params.get("points_max");

            let result = tickets;

            if (sprintId === "none") {
                result = result.filter((ticket) => ticket.sprint === null);
            } else if (sprintId !== null) {
                result = result.filter((ticket) => ticket.sprint === Number(sprintId));
            }

            if (done === "true") {
                result = result.filter((ticket) => ticket.status === "DONE");
            } else if (done === "false") {
                result = result.filter((ticket) => ticket.status !== "DONE");
            }

            if (types?.length) {
                result = result.filter((ticket) => types.includes(ticket.type));
            }

            if (statuses?.length) {
                result = result.filter((ticket) => statuses.includes(ticket.status));
            }

            if (priorities?.length) {
                result = result.filter((ticket) =>
                    ticket.priority_level !== null
                    && ticket.priority_level !== undefined
                    && priorities.includes(ticket.priority_level)
                );
            }

            if (search) {
                result = result.filter((ticket) =>
                    ticket.title.toLowerCase().includes(search)
                    || ticket.description.toLowerCase().includes(search)
                );
            }

            if (pointsMin !== null) {
                result = result.filter((ticket) =>
                    ticket.estimate_points !== null
                    && ticket.estimate_points >= Number(pointsMin)
                );
            }

            if (pointsMax !== null) {
                result = result.filter((ticket) =>
                    ticket.estimate_points !== null
                    && ticket.estimate_points <= Number(pointsMax)
                );
            }

            return HttpResponse.json(
                result.sort((a, b) => a.priority - b.priority || a.id - b.id)
            );
        }),
        http.get("/api/tickets/:ticketId/", ({ params }) => {
            const ticketId = Number(params.ticketId);
            const ticket = tickets.find((item) => item.id === ticketId);

            if (!ticket) {
                return HttpResponse.json(
                    { detail: "Ticket not found." },
                    { status: 404 }
                );
            }

            return HttpResponse.json(ticket);
        }),
        http.patch("/api/tickets/:ticketId/", async ({ params, request }) => {
            const ticketId = Number(params.ticketId);
            const ticket = tickets.find((item) => item.id === ticketId);
            if (!ticket) {
                return HttpResponse.json({ detail: "Ticket not found." }, { status: 404 });
            }

            const payload = await request.json() as {
                sprint?: number | null;
                teams?: number[];
                priority_level?: PriorityLevel;
            };
            onTicketPatch?.(ticketId, payload);
            const updatedTicket: BacklogTicket = {
                ...ticket,
                sprint: payload.sprint === undefined ? ticket.sprint : payload.sprint,
                teams: payload.teams === undefined ? ticket.teams : payload.teams,
                priority_level: payload.priority_level ?? ticket.priority_level,
            };
            tickets = tickets.map((item) => item.id === ticketId ? updatedTicket : item);
            return HttpResponse.json(updatedTicket);
        }),
        http.get("/api/memberships/", ({ request }) => {
            const sprintId = Number(new URL(request.url).searchParams.get("sprint"));
            return HttpResponse.json(
                memberships.filter((membership) => membership.sprint === sprintId)
            );
        }),
        http.get(API_ENDPOINTS.TEAMS, () => HttpResponse.json(teams)),
        http.get(`${API_ENDPOINTS.USERS}:userId/teams/`, ({ request }) => {
            const sprintId = Number(new URL(request.url).searchParams.get("sprintId"));
            const teamId = userTeamsBySprint[sprintId];
            const team = teamId === null || teamId === undefined
                ? undefined
                : teams.find((item) => item.id === teamId);
            return HttpResponse.json(
                team ? [{ id: team.id, name: team.name }] : []
            );
        }),
        http.get(`${API_ENDPOINTS.TEAMS}capacity/`, () =>
            HttpResponse.json(capacities)
        ),
    ];
}
