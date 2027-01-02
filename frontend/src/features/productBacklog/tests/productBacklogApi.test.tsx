
import { beforeEach, describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";

import { server } from "../../../tests/mocks/server";
import type { CreateTicketPayload, UpdateTicketPayload, } from "../productBacklogTypes";
import {
    createTicket,
    deleteTicket,
    getBacklogTickets,
    getTicketDetail,
    reorderBacklogTicket,
    updateTicket,
} from "../productBacklogApi";
import API_ENDPOINTS from "../../../constants/apiEndPoints";
import {
    backlogTickets,
    reorderTicketRequest,
} from "./productBacklog.fixtures";
import {
    clearSessionUser,
    saveSessionUser,
} from "../../authentication/authenticationSession";

describe("deleteTicket", () => {
    it("accepts a 204 response without a body", async () => {
        await expect(deleteTicket(backlogTickets[0].id)).resolves.toBeUndefined();
    });

    it("uses the shared error fallback for an empty server error", async () => {
        server.use(
            http.delete(API_ENDPOINTS.TICKET_DETAIL(2), () =>
                new HttpResponse(null, { status: 500 })
            )
        );
        await expect(deleteTicket(2)).rejects.toThrow(
            "Something went wrong on the server. Please try again."
        );
    });
});

describe("createTicket", () => {
    const ticketData: CreateTicketPayload = {
        type: "STORY",
        title: "Implement login",
        description: "Implement user authentication",
        estimate_points: 5,
        parent: null,
    };

    beforeEach(() => {
        server.resetHandlers();
        clearSessionUser();
    });

    it("sends a POST request with the correct ticket data", async () => {
        let receivedMethod = "";
        let receivedPayload: unknown;

        server.use(
            http.post(API_ENDPOINTS.TICKETS, async ({ request }) => {
                receivedMethod = request.method;
                receivedPayload = await request.json();

                return HttpResponse.json(
                    { id: 1, title: "Implement login" },
                    { status: 201 }
                );
            })
        );

        await createTicket(ticketData);

        expect(receivedMethod).toBe("POST");
        expect(receivedPayload).toEqual(ticketData);
    });

    it("sends the current user's ID with API requests", async () => {
        saveSessionUser({
            id: 42,
            username: "ana",
            first_name: "Ana",
            last_name: "Example",
            role: "DEVELOPER",
        });
        let receivedUserId: string | null = null;
        server.use(
            http.post(API_ENDPOINTS.TICKETS, ({ request }) => {
                receivedUserId = request.headers.get("X-User-Id");
                return HttpResponse.json({ id: 1 }, { status: 201 });
            })
        );

        await createTicket(ticketData);

        expect(receivedUserId).toBe("42");
    });

    it("resolves when the ticket is created successfully", async () => {
        server.use(
            http.post(API_ENDPOINTS.TICKETS, () => {
                return HttpResponse.json(
                    { id: 1, title: "Implement login" },
                    { status: 201 }
                );
            })
        );

        await expect(createTicket(ticketData)).resolves.toBeUndefined();
    });

    it("throws the backend detail message when the request fails", async () => {
        server.use(
            http.post(API_ENDPOINTS.TICKETS, () => {
                return HttpResponse.json(
                    { detail: "Invalid ticket information." },
                    { status: 400 }
                );
            })
        );

        await expect(createTicket(ticketData)).rejects.toThrow(
            "Invalid ticket information."
        );
    });

    it("returns field-level validation errors when no detail is provided", async () => {
        server.use(
            http.post(API_ENDPOINTS.TICKETS, () => {
                return HttpResponse.json(
                    { title: ["This field is required."] },
                    { status: 400 }
                );
            })
        );

        await expect(createTicket(ticketData)).rejects.toThrow(
            "This field is required."
        );
    });

    it("uses the backend detail message for server errors when provided", async () => {
        server.use(
            http.post(API_ENDPOINTS.TICKETS, () => {
                return HttpResponse.json(
                    { detail: "Internal server error." },
                    { status: 500 }
                );
            })
        );

        await expect(createTicket(ticketData)).rejects.toThrow(
            "Internal server error."
        );
    });

    it("uses the server fallback message when a 500 response has no detail", async () => {
        server.use(
            http.post(API_ENDPOINTS.TICKETS, () => {
                return new HttpResponse(null, { status: 500 });
            })
        );

        await expect(createTicket(ticketData)).rejects.toThrow(
            "Something went wrong on the server. Please try again."
        );
    });

    it("handles an invalid JSON response", async () => {
        server.use(
            http.post(API_ENDPOINTS.TICKETS, () => {
                return new HttpResponse("Invalid JSON", {
                    status: 400,
                    headers: {
                        "Content-Type": "application/json",
                    },
                });
            })
        );

        await expect(createTicket(ticketData)).rejects.toThrow(
            "Unable to complete the request."
        );
    });

    it("propagates network errors from the API client", async () => {
        server.use(
            http.post(API_ENDPOINTS.TICKETS, () => {
                return HttpResponse.error();
            })
        );

        await expect(createTicket(ticketData)).rejects.toThrow(
            "Unable to connect to the server. Please check your connection and try again."
        );
    });

    it("fetches backlog tickets sorted by priority", async () => {
        const expectedTickets = [...backlogTickets].sort(
            (a, b) => a.priority - b.priority
        );

        server.use(
            http.get(API_ENDPOINTS.TICKETS, () => {
                return HttpResponse.json(backlogTickets, { status: 200 });
            })
        );

        await expect(getBacklogTickets()).resolves.toEqual(expectedTickets);
    });

    it("requests unfinished tickets when done is false", async () => {
        let receivedQuery = "";
        server.use(
            http.get(API_ENDPOINTS.TICKETS, ({ request }) => {
                receivedQuery = new URL(request.url).search;
                return HttpResponse.json(backlogTickets, { status: 200 });
            })
        );

        await getBacklogTickets({ done: false });

        expect(receivedQuery).toBe("?done=false");
    });

    it("sends multiple ticket types in a single type filter", async () => {
        let receivedType: string | null = null;
        server.use(
            http.get(API_ENDPOINTS.TICKETS, ({ request }) => {
                receivedType = new URL(request.url).searchParams.get("type");
                return HttpResponse.json(backlogTickets);
            })
        );

        await getBacklogTickets({ type: "BUG,STORY" });

        expect(receivedType).toBe("BUG,STORY");
    });

    it.each(["HIGH", "MEDIUM", "LOW"] as const)(
        "filters backlog tickets by priority level %s",
        async (priorityLevel) => {
            let receivedPriority: string | null = null;
            server.use(
                http.get(API_ENDPOINTS.TICKETS, ({ request }) => {
                    receivedPriority = new URL(request.url).searchParams.get(
                        "priority_level"
                    );
                    return HttpResponse.json(backlogTickets);
                })
            );

            await getBacklogTickets({ priority_level: priorityLevel });

            expect(receivedPriority).toBe(priorityLevel);
        }
    );

    it("omits the priority-level query parameter when no level is selected", async () => {
        let receivedParams: URLSearchParams | undefined;
        server.use(
            http.get(API_ENDPOINTS.TICKETS, ({ request }) => {
                receivedParams = new URL(request.url).searchParams;
                return HttpResponse.json(backlogTickets);
            })
        );

        await getBacklogTickets();

        expect(receivedParams?.has("priority_level")).toBe(false);
    });

    it("combines priority-level filtering with the existing backlog filters", async () => {
        let receivedParams: URLSearchParams | undefined;
        server.use(
            http.get(API_ENDPOINTS.TICKETS, ({ request }) => {
                receivedParams = new URL(request.url).searchParams;
                return HttpResponse.json(backlogTickets);
            })
        );

        await getBacklogTickets({
            search: " login ",
            type: "STORY",
            status: "TODO",
            team: "3",
            priority_level: "MEDIUM",
            sprint: 4,
            done: false,
        });

        expect(Object.fromEntries(receivedParams ?? [])).toEqual({
            search: "login",
            type: "STORY",
            status: "TODO",
            priority_level: "MEDIUM",
            team: "3",
            sprint: "4",
            done: "false",
        });
    });

    it("sends the moved ticket, anchor, and relative placement", async () => {
        let receivedPayload: unknown;

        server.use(
            http.post(API_ENDPOINTS.TICKETS_REORDER, async ({ request }) => {
                receivedPayload = await request.json();

                return HttpResponse.json(backlogTickets, { status: 200 });
            })
        );

        await reorderBacklogTicket(
            reorderTicketRequest.ticket_id,
            reorderTicketRequest.target_ticket_id,
            reorderTicketRequest.placement
        );

        expect(receivedPayload).toEqual(reorderTicketRequest);
    });

    it("throws a backend detail message when reorder fails", async () => {
        server.use(
            http.post(API_ENDPOINTS.TICKETS_REORDER, () => {
                return HttpResponse.json(
                    { detail: "Unable to reorder tickets." },
                    { status: 400 }
                );
            })
        );

        await expect(reorderBacklogTicket(2, 1, "before")).rejects.toThrow(
            "Unable to reorder tickets."
        );
    });
});

describe("getTicketDetail", () => {
    beforeEach(() => {
        server.resetHandlers();
    });

    it("fetches the ticket detail endpoint", async () => {
        let receivedMethod = "";
        server.use(
            http.get(
                API_ENDPOINTS.TICKET_DETAIL(backlogTickets[0].id),
                ({ request }) => {
                    receivedMethod = request.method;
                    return HttpResponse.json(backlogTickets[0]);
                }
            )
        );

        await expect(
            getTicketDetail(backlogTickets[0].id)
        ).resolves.toEqual(backlogTickets[0]);
        expect(receivedMethod).toBe("GET");
    });

    it("throws the backend detail message when the request fails", async () => {
        server.use(
            http.get(
                API_ENDPOINTS.TICKET_DETAIL(backlogTickets[0].id),
                () =>
                    HttpResponse.json(
                        { detail: "Unable to load ticket details." },
                        { status: 500 }
                    )
            )
        );

        await expect(
            getTicketDetail(backlogTickets[0].id)
        ).rejects.toThrow("Unable to load ticket details.");
    });

    it("shows a readable message when the error response is empty", async () => {
        server.use(
            http.get(
                API_ENDPOINTS.TICKET_DETAIL(backlogTickets[0].id),
                () => new HttpResponse(null, { status: 500 })
            )
        );

        await expect(
            getTicketDetail(backlogTickets[0].id)
        ).rejects.toThrow("Something went wrong on the server. Please try again.");
    });
});

describe("updateTicket", () => {
    const ticketId = 1;

    const updateData: UpdateTicketPayload = {
        type: "STORY",
        title: "Implement login page",
        description: "Implement user authentication",
        estimate_points: 8,
        status: "TODO",
        parent: null,
        teams: [],
        priority_level: "LOW",

    };

    beforeEach(() => {
        server.resetHandlers();
    });

    it("sends a PATCH request to the correct ticket endpoint", async () => {
        let receivedMethod = "";
        let receivedPayload: unknown;

        server.use(
            http.patch(
                API_ENDPOINTS.TICKET_DETAIL(ticketId),
                async ({ request }) => {
                    receivedMethod = request.method;
                    receivedPayload = await request.json();

                    return HttpResponse.json(
                        {
                            ...backlogTickets[0],
                            ...updateData,
                        },
                        { status: 200 }
                    );
                }
            )
        );

        await updateTicket(ticketId, updateData);

        expect(receivedMethod).toBe("PATCH");
        expect(receivedPayload).toEqual(updateData);
    });

    it("returns the updated ticket when the request succeeds", async () => {
        const updatedTicket = {
            ...backlogTickets[0],
            ...updateData,
        };

        server.use(
            http.patch(
                API_ENDPOINTS.TICKET_DETAIL(ticketId),
                () => HttpResponse.json(updatedTicket, { status: 200 })
            )
        );

        await expect(
            updateTicket(ticketId, updateData)
        ).resolves.toEqual(updatedTicket);
    });

    it("throws the backend validation message when the update fails", async () => {
        server.use(
            http.patch(
                API_ENDPOINTS.TICKET_DETAIL(ticketId),
                () =>
                    HttpResponse.json(
                        { title: ["This field is required."] },
                        { status: 400 }
                    )
            )
        );

        await expect(
            updateTicket(ticketId, updateData)
        ).rejects.toThrow("This field is required.");
    });

    it("throws the server error message when the update fails", async () => {
        server.use(
            http.patch(
                API_ENDPOINTS.TICKET_DETAIL(ticketId),
                () =>
                    HttpResponse.json(
                        { detail: "Unable to update ticket." },
                        { status: 500 }
                    )
            )
        );

        await expect(
            updateTicket(ticketId, updateData)
        ).rejects.toThrow("Unable to update ticket.");
    });
});
