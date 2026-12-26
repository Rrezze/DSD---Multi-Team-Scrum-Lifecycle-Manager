import { beforeEach, describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import API_ENDPOINTS from "../../../constants/apiEndPoints";
import { server } from "../../../tests/mocks/server";
import {
    deleteTeamBoardTicket,
    getRunningWarning,
    getTeamBoardTicket,
    getTeamBoardTickets,
    updateTeamBoardTicket,
    updateTeamBoardTicketStatus,
} from "../teamBoardsApi";
import { ticketsFixture } from "./teamBoards.fixtures";

describe("teamBoardsApi", () => {
    beforeEach(() => {
        server.resetHandlers();
    });

    it("fetches tickets filtered by team and sprint", async () => {
        let receivedUrl: URL | undefined;
        server.use(
            http.get(API_ENDPOINTS.TICKETS, ({ request }) => {
                receivedUrl = new URL(request.url);
                return HttpResponse.json([ticketsFixture[0]]);
            })
        );

        await expect(getTeamBoardTickets(10, 5)).resolves.toEqual([
            ticketsFixture[0],
        ]);
        expect(receivedUrl?.searchParams.get("team")).toBe("10");
        expect(receivedUrl?.searchParams.get("sprint")).toBe("5");
    });

    it("fetches the running tickets warning of a team in a sprint", async () => {
        let receivedUrl: URL | undefined;
        server.use(
            http.get(`${API_ENDPOINTS.TEAMS}running/`, ({ request }) => {
                receivedUrl = new URL(request.url);
                return HttpResponse.json([
                    { team: 10, warning: "You have 5 people and 8 tickets running" },
                ]);
            })
        );

        await expect(getRunningWarning(10, 5)).resolves.toBe(
            "You have 5 people and 8 tickets running"
        );
        expect(receivedUrl?.searchParams.get("team")).toBe("10");
        expect(receivedUrl?.searchParams.get("sprint")).toBe("5");
    });

    it("rejects malformed ticket responses", async () => {
        server.use(
            http.get(API_ENDPOINTS.TICKETS, () =>
                HttpResponse.json([{ id: 1, title: "Incomplete ticket" }])
            )
        );

        await expect(getTeamBoardTickets(10, 5)).rejects.toThrow(
            "Invalid team board tickets response."
        );
    });

    it("fetches a parent ticket by ID", async () => {
        server.use(
            http.get(API_ENDPOINTS.TICKET_DETAIL(233), () =>
                HttpResponse.json({
                    ...ticketsFixture[0],
                    status: "DONE",
                    completed_in_version: 12,
                })
            )
        );

        await expect(getTeamBoardTicket(233)).resolves.toMatchObject({
            status: "DONE",
            completed_in_version: 12,
        });
    });

    it("rejects an incomplete parent ticket response", async () => {
        server.use(
            http.get(API_ENDPOINTS.TICKET_DETAIL(233), () =>
                HttpResponse.json({ id: 233, title: "Incomplete ticket" })
            )
        );

        await expect(getTeamBoardTicket(233)).rejects.toThrow(
            "Invalid team board ticket response."
        );
    });

    it("patches only the ticket status", async () => {
        let receivedPayload: unknown;
        const updatedTicket = { ...ticketsFixture[0], status: "DONE" as const };
        server.use(
            http.patch(API_ENDPOINTS.TICKET_DETAIL(233), async ({ request }) => {
                receivedPayload = await request.json();
                return HttpResponse.json(updatedTicket);
            })
        );

        await expect(updateTeamBoardTicketStatus(233, "DONE"))
            .resolves.toEqual(updatedTicket);
        expect(receivedPayload).toEqual({ status: "DONE" });
    });

    it("rejects incomplete ticket data from a status update", async () => {
        server.use(
            http.patch(API_ENDPOINTS.TICKET_DETAIL(233), () =>
                HttpResponse.json({ id: 233, status: "DONE" })
            )
        );

        await expect(updateTeamBoardTicketStatus(233, "DONE")).rejects.toThrow(
            "Invalid updated team board ticket response."
        );
    });

    it("patches editable ticket fields including status", async () => {
        let receivedPayload: unknown;
        server.use(
            http.patch(API_ENDPOINTS.TICKET_DETAIL(233), async ({ request }) => {
                receivedPayload = await request.json();
                return HttpResponse.json({
                    ...ticketsFixture[0],
                    title: "Updated ticket title",
                });
            })
        );

        await expect(updateTeamBoardTicket(233, {
            type: "BUG",
            priority_level: "LOW",
            status: "IN_PROGRESS",
            title: "Updated ticket title",
            description: "Updated description",
            estimate_points: null,
            parent: null,
            assignees: [101, 102],
            teams: [10, 20],
        })).resolves.toMatchObject({ title: "Updated ticket title" });

        expect(receivedPayload).toEqual({
            type: "BUG",
            priority_level: "LOW",
            status: "IN_PROGRESS",
            title: "Updated ticket title",
            description: "Updated description",
            estimate_points: null,
            parent: null,
            assignees: [101, 102],
            teams: [10, 20],
        });
        expect(receivedPayload).toHaveProperty("status", "IN_PROGRESS");
    });

    it("deletes a ticket", async () => {
        let receivedMethod = "";
        server.use(
            http.delete(API_ENDPOINTS.TICKET_DETAIL(233), ({ request }) => {
                receivedMethod = request.method;
                return new HttpResponse(null, { status: 204 });
            })
        );

        await expect(deleteTeamBoardTicket(233)).resolves.toBeUndefined();
        expect(receivedMethod).toBe("DELETE");
    });

    it("surfaces API errors when updating ticket status", async () => {
        server.use(
            http.patch(API_ENDPOINTS.TICKET_DETAIL(233), () =>
                HttpResponse.json(
                    { detail: "Ticket status cannot be changed." },
                    { status: 400 }
                )
            )
        );

        await expect(updateTeamBoardTicketStatus(233, "DONE")).rejects.toThrow(
            "Ticket status cannot be changed."
        );
    });
});
