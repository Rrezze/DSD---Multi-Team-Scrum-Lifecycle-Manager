import { http, HttpResponse } from "msw";
import API_ENDPOINTS from "../../../constants/apiEndPoints";
import { backlogTickets, createdTicket } from "./productBacklog.fixtures";

const reorderedBacklogTickets = backlogTickets
    .slice()
    .reverse()
    .map((ticket, index) => ({
        ...ticket,
        priority: index + 1,
    }));

export const productBacklogHandlers = [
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
    http.get(API_ENDPOINTS.TICKETS, () => {
        return HttpResponse.json(backlogTickets, {
            status: 200,
        });
    }),

    http.delete(API_ENDPOINTS.TICKET_DETAIL(backlogTickets[0].id), () => {
        return new HttpResponse(null, { status: 204 });
    }),

    http.get(API_ENDPOINTS.TICKET_DETAIL(1), () => {
        return HttpResponse.json(backlogTickets[0], {
            status: 200,
        });
    }),

    http.get(API_ENDPOINTS.TICKET_DETAIL(2), () => {
        return HttpResponse.json(backlogTickets[1], {
            status: 200,
        });
    }),

    http.post(API_ENDPOINTS.TICKETS, async ({ request }) => {
        const payload = await request.json();

        if (
            payload &&
            typeof payload === "object" &&
            "title" in payload
        ) {
            return HttpResponse.json(createdTicket, {
                status: 201,
            });
        }

        return HttpResponse.json(
            { detail: "Invalid ticket payload." },
            { status: 400 }
        );
    }),

    http.post(API_ENDPOINTS.TICKETS_REORDER, async ({ request }) => {
        const payload = await request.json();

        if (
            payload &&
            typeof payload === "object" &&
            "ticket_id" in payload &&
            "target_ticket_id" in payload &&
            "placement" in payload
        ) {
            return HttpResponse.json(reorderedBacklogTickets, {
                status: 200,
            });
        }

        return HttpResponse.json(
            { detail: "Invalid reorder payload." },
            { status: 400 }
        );
    }),
];