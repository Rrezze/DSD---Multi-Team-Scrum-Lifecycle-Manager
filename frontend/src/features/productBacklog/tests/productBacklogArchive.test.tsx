import "@testing-library/jest-dom/vitest";
import { beforeEach, describe, expect, it } from "vitest";
import {
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from "@testing-library/react";
import { http, HttpResponse } from "msw";

import API_ENDPOINTS from "../../../constants/apiEndPoints";
import { AuthProvider } from "../../authentication/authContext";
import { saveSessionUser } from "../../authentication/authenticationSession";
import { loginUser } from "../../authentication/tests/authentication.fixtures";
import { server } from "../../../tests/mocks/server";
import ProductBacklog from "../productBacklog";
import { backlogTickets } from "./productBacklog.fixtures";

describe("Product backlog archive", () => {
    const ticketRequests: URLSearchParams[] = [];

    beforeEach(() => {
        ticketRequests.length = 0;
        saveSessionUser({ ...loginUser, role: "PRODUCT_OWNER" });
        server.resetHandlers();

        const tickets = [
            ...backlogTickets,
            {
                ...backlogTickets[0],
                id: 3,
                title: "Completed ticket",
                status: "DONE",
            },
            {
                ...backlogTickets[0],
                id: 4,
                title: "Completed sprint ticket",
                status: "DONE",
                sprint: 7,
            },
        ];

        server.use(
            http.get(API_ENDPOINTS.TEAMS, () => HttpResponse.json([])),
            http.get(API_ENDPOINTS.TICKET_DETAIL(3), () =>
                HttpResponse.json({
                    ...backlogTickets[0],
                    id: 3,
                    title: "Completed ticket",
                    status: "DONE",
                })
            ),
            http.get(API_ENDPOINTS.TICKETS, ({ request }) => {
                const params = new URL(request.url).searchParams;
                ticketRequests.push(params);
                const search = params.get("search")?.toLowerCase();
                const done = params.get("done");

                return HttpResponse.json(
                    tickets.filter((ticket) => {
                        if (done === "true" && ticket.status !== "DONE") {
                            return false;
                        }
                        if (done === "false" && ticket.status === "DONE") {
                            return false;
                        }
                        return !search || ticket.title.toLowerCase().includes(search);
                    })
                );
            })
        );
    });

    it("switches between backlog and done-only archive mode", async () => {
        render(<ProductBacklog />, { wrapper: AuthProvider });

        await screen.findByText("Implement login");
        fireEvent.click(screen.getByRole("button", { name: "Archive" }));

        expect(
            await screen.findByRole("heading", { name: "Archive" })
        ).toBeVisible();
        const archiveTable = await screen.findByRole("table");
        expect(within(archiveTable).getByText("Completed ticket")).toBeVisible();
        expect(
            within(archiveTable).getByText("Completed sprint ticket")
        ).toBeVisible();
        expect(within(archiveTable).queryByText("Implement login")).toBeNull();
        expect(screen.queryByText("Status", { exact: true })).toBeNull();
        expect(
            within(archiveTable).getAllByRole("button", {
                name: /Delete ticket #/,
            })
        ).toHaveLength(2);
        expect(
            screen.queryByRole("button", { name: /Drag ticket/ })
        ).toBeNull();
        expect(
            ticketRequests.some((params) => params.get("done") === "true")
        ).toBe(true);

        fireEvent.click(within(archiveTable).getByText("Completed ticket"));
        expect(
            await screen.findByRole("heading", { name: "View Ticket #3" })
        ).toBeVisible();
        expect(
            screen.getByRole("button", { name: "Edit Ticket" })
        ).toBeVisible();
        fireEvent.click(screen.getByRole("button", { name: "Hide ticket details" }));

        const search = screen.getByRole("textbox", {
            name: "Search tickets by title or description",
        });
        fireEvent.change(search, { target: { value: "Completed sprint" } });
        expect(
            await screen.findByText("Completed sprint ticket")
        ).toBeVisible();
        await waitFor(() => {
            expect(
                within(screen.getByRole("table")).queryByText(
                    "Completed ticket"
                )
            ).toBeNull();
        });

        fireEvent.change(search, { target: { value: "Nothing like this" } });
        expect(
            await screen.findByText("No completed tickets found in the archive.")
        ).toBeVisible();

        fireEvent.click(
            screen.getByRole("button", { name: "Product Backlog" })
        );
        expect(
            await screen.findByRole("heading", { name: "Product Backlog" })
        ).toBeVisible();
        expect(
            screen.getByRole("textbox", {
                name: "Search tickets by title or description",
            })
        ).toHaveValue("");
        expect(screen.getByText("Status", { exact: true })).toBeVisible();
        expect(await screen.findByText("Implement login")).toBeVisible();
        expect(
            ticketRequests.some((params) => params.get("done") === "false")
        ).toBe(true);
    });
});
