import { http, HttpResponse } from "msw";
import API_ENDPOINTS from "../../../constants/apiEndPoints";
import type { ApiBoardTicket } from "../teamBoardsTypes";
import {
    capacitiesFixture,
    membershipsFixture,
    sprintsFixture,
    teamsFixture,
    ticketsFixture,
    usersFixture,
} from "./teamBoards.fixtures";

let tickets: ApiBoardTicket[] = [];

export function resetTeamBoardsApiState() {
    tickets = ticketsFixture.map((ticket) => ({ ...ticket }));
}

export const teamBoardsHandlers = [
    http.get(API_ENDPOINTS.VERSIONS, () =>
        HttpResponse.json([
            {
                id: 1,
                name: "Version 1",
                is_current: true,
                start_date: "2026-01-01",
                end_date: null,
                description: "Current version",
                created_at: "2026-01-01T00:00:00Z",
            },
        ])
    ),
    http.get(API_ENDPOINTS.TEAMS, () =>
        HttpResponse.json(teamsFixture)
    ),

    http.get(API_ENDPOINTS.SPRINTS, () =>
        HttpResponse.json(sprintsFixture)
    ),

    http.get(API_ENDPOINTS.USERS, () =>
        HttpResponse.json(usersFixture)
    ),

    http.get(`${API_ENDPOINTS.USERS}:userId/teams/`, ({ params, request }) => {
        const userId = Number(params.userId);
        const sprintId = Number(new URL(request.url).searchParams.get("sprintId"));
        const teams = membershipsFixture
            .filter((membership) =>
                membership.user === userId && membership.sprint === sprintId
            )
            .map((membership) => {
                const team = teamsFixture.find((item) => item.id === membership.team);
                return team ? { id: team.id, name: team.name } : null;
            })
            .filter((team) => team !== null);
        return HttpResponse.json(teams);
    }),

    http.get("/api/memberships/", ({ request }) => {
        const url = new URL(request.url);
        const sprint = Number(url.searchParams.get("sprint"));
        return HttpResponse.json(
            membershipsFixture.filter((membership) => membership.sprint === sprint)
        );
    }),

    http.get(`${API_ENDPOINTS.TEAMS}running/`, () => HttpResponse.json([])),

    http.get(`${API_ENDPOINTS.TEAMS}capacity/`, ({ request }) => {
        const sprint = new URL(request.url).searchParams.get("sprint");
        return HttpResponse.json(
            sprint === "5"
                ? capacitiesFixture
                : [
                    { team: 10, team_name: "Platform", capacity_points: 13 },
                    { team: 20, team_name: "QA", capacity_points: 0 },
                ]
        );
    }),

    http.get(API_ENDPOINTS.TICKETS, ({ request }) => {
        const url = new URL(request.url);
        const teamId = Number(url.searchParams.get("team"));
        const sprintId = Number(url.searchParams.get("sprint"));
        return HttpResponse.json(
            tickets.filter(
                (ticket) =>
                    ticket.sprint === sprintId &&
                    ticket.teams.includes(teamId)
            )
        );
    }),

    http.get(`${API_ENDPOINTS.TICKETS}:ticketId/`, ({ params }) => {
        const ticket = tickets.find((item) => item.id === Number(params.ticketId));
        return ticket
            ? HttpResponse.json(ticket)
            : HttpResponse.json({ detail: "Ticket not found." }, { status: 404 });
    }),

    http.patch(
        `${API_ENDPOINTS.TICKETS}:ticketId/`,
        async ({ params, request }) => {
            const ticketId = Number(params.ticketId);
            const payload = await request.json() as Partial<ApiBoardTicket>;
            const ticket = tickets.find((item) => item.id === ticketId);

            if (!ticket) {
                return HttpResponse.json(
                    { detail: "Ticket not found." },
                    { status: 404 }
                );
            }

            Object.assign(ticket, payload);
            ticket.updated_at = "2026-11-29T10:00:00Z";
            return HttpResponse.json(ticket);
        }
    ),

    http.delete(
        `${API_ENDPOINTS.TICKETS}:ticketId/`,
        ({ params }) => {
            const ticketId = Number(params.ticketId);
            if (!tickets.some((ticket) => ticket.id === ticketId)) {
                return HttpResponse.json(
                    { detail: "Ticket not found." },
                    { status: 404 }
                );
            }

            const idsToDelete = new Set([ticketId]);
            let foundChild = true;
            while (foundChild) {
                foundChild = false;
                tickets.forEach((ticket) => {
                    if (ticket.parent !== null && idsToDelete.has(ticket.parent)) {
                        idsToDelete.add(ticket.id);
                        foundChild = true;
                    }
                });
            }
            tickets = tickets.filter((ticket) => !idsToDelete.has(ticket.id));
            return new HttpResponse(null, { status: 204 });
        }
    ),
];
