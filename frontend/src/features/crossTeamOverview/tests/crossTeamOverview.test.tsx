import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { delay, http, HttpResponse } from "msw";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { beforeEach, describe, expect, it } from "vitest";

import { ticketCardStyles, truncateTicketTitle } from "../../../components/ticketCard/ticketCard";
import cardStyles from "../../../components/ticketCard/ticketCard.module.css";
import API_ENDPOINTS from "../../../constants/apiEndPoints";
import { routes } from "../../../router";
import { server } from "../../../tests/mocks/server";
import { saveSessionUser } from "../../authentication/authenticationSession";
import { loginUser } from "../../authentication/tests/authentication.fixtures";
import { overviewHandlers } from "./crossTeamOverview.handlers";
import { overviewTickets, sharedTicket } from "./crossTeamOverview.fixtures";

function openOverview(path = "/overview") {
    const router = createMemoryRouter(routes, { initialEntries: [path] });
    render(<RouterProvider router={router} />);
}

function selectSprint(name: string) {
    fireEvent.click(screen.getByRole("button", { name: "Sprint" }));
    fireEvent.click(screen.getByRole("button", { name }));
}

describe("Cross-Team Overview", () => {
    beforeEach(() => {
        sessionStorage.clear();
        saveSessionUser(loginUser);
        server.use(...overviewHandlers);
    });

    it("requires a signed-in user", async () => {
        sessionStorage.clear();
        openOverview();
        expect(await screen.findByRole("textbox", { name: "Username" })).toBeVisible();
    });

    it("counts shared estimates once per sprint and on each team", async () => {
        openOverview();
        await screen.findByText("1 ticket");
        expect(screen.getByText("Sprint 5")).toBeVisible();
        const summary = within(screen.getByRole("region", { name: "Sprint workload" }));
        expect(summary.getByText("5 pts")).toBeVisible();
        expect(summary.getByText("3 pts")).toBeVisible();
        expect(summary.getByText("8 pts")).toBeVisible();
        expect(screen.getByText("3 / 8")).toBeVisible();
        expect(screen.getByText("0 / 7")).toBeVisible();
        expect(screen.getByRole("link", { name: /Unassigned/i })).toHaveAttribute("href", "/sprints?sprint=5");
        expect(screen.getByRole("link", { name: /Integration/ })).toHaveAttribute("href", "/boards?sprint=5&team=2");
    });

    it("opens current ticket details read-only and closes them", async () => {
        openOverview();
        const card = await screen.findByRole("button", { name: /#1 Implement login/ });
        expect(card).toHaveClass(cardStyles.card);
        expect(card).toHaveAttribute("draggable", "false");
        expect(within(card).getByText(sharedTicket.type)).toHaveClass(ticketCardStyles.typeBadge);
        expect(within(card).getByText("#1")).toHaveClass(ticketCardStyles.ticketId);
        expect(within(card).getByText(sharedTicket.title)).toHaveClass(ticketCardStyles.title);
        expect(within(card).getByText("5 pts")).toHaveClass(ticketCardStyles.points);
        expect(within(card).getByText("Platform")).toBeVisible();
        expect(within(card).getByText("Integration")).toBeVisible();
        expect(within(card).getByText("IN QA")).toBeVisible();
        fireEvent.click(card);
        const dialog = within(await screen.findByRole("dialog"));
        expect(dialog.getByText("Latest ticket description")).toBeVisible();
        expect(dialog.getByText("Platform")).toBeVisible();
        expect(dialog.queryByText("Edit Ticket")).toBeNull();
        fireEvent.click(dialog.getByText("Cancel"));
        expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("uses the shared title truncation while retaining the full accessible ticket name", async () => {
        const title = "A shared ticket with a long title that should be truncated consistently across the application";
        server.use(http.get(API_ENDPOINTS.TICKETS, () => HttpResponse.json([
            { ...sharedTicket, title, estimate_points: null },
        ])));
        openOverview();
        const card = await screen.findByRole("button", { name: new RegExp(title) });
        expect(within(card).getByText(truncateTicketTitle(title))).toHaveAttribute("title", title);
        expect(within(card).getByText("—")).toBeVisible();
        expect(card).toHaveAccessibleName(/not estimated/);
    });

    it("blocks all shared cards while loading details and restores them on failure", async () => {
        const otherTicket = { ...sharedTicket, id: 8, title: "Another shared ticket" };
        let detailRequests = 0;
        server.use(
            http.get(API_ENDPOINTS.TICKETS, () => HttpResponse.json([...overviewTickets, otherTicket])),
            http.get(API_ENDPOINTS.TICKET_DETAIL(sharedTicket.id), async () => {
                detailRequests++;
                await delay(100);
                return HttpResponse.json({ detail: "Unable to load ticket details." }, { status: 503 });
            }, { once: true }),
            http.get(API_ENDPOINTS.TICKET_DETAIL(otherTicket.id), () => {
                detailRequests++;
                return HttpResponse.json(otherTicket);
            }),
        );
        openOverview();
        const card = await screen.findByRole("button", { name: /#1 Implement login/ });
        const otherCard = screen.getByRole("button", { name: /#8 Another shared ticket/ });
        fireEvent.click(card);
        expect(screen.getByText("Loading ticket #1...")).toBeVisible();
        expect(card).toBeDisabled();
        expect(otherCard).toBeDisabled();
        fireEvent.click(card);
        fireEvent.click(otherCard);
        expect(await screen.findByRole("alert")).toHaveTextContent("Unable to load ticket details.");
        expect(detailRequests).toBe(1);
        expect(card).toBeEnabled();
        expect(otherCard).toBeEnabled();
        fireEvent.click(card);
        expect(within(await screen.findByRole("dialog")).getByText("Latest ticket description")).toBeVisible();
        await waitFor(() => expect(card).toBeEnabled());
    });

    it("loads the selected sprint's capacity and retains historical ticket details", async () => {
        let detailRequests = 0;
        server.use(http.get(API_ENDPOINTS.TICKET_DETAIL(sharedTicket.id), () => {
            detailRequests++;
            return HttpResponse.json({ ...sharedTicket, description: "Latest ticket description" });
        }));
        openOverview();
        await screen.findByText("1 ticket");
        selectSprint("Sprint 6");
        expect(await screen.findByText("Over capacity by 4 pts")).toBeVisible();
        expect(screen.getByText("No shared tickets in this sprint.")).toBeVisible();
        expect(screen.getByRole("link", { name: /Unassigned/i })).toHaveAttribute("href", "/sprints?sprint=6");
        selectSprint("Sprint 4");
        fireEvent.click(await screen.findByText("Moved to Sprint 5"));
        expect(screen.getByText("Back to backlog")).toBeVisible();
        expect(within(screen.getByRole("dialog")).getByText(sharedTicket.description)).toBeVisible();
        expect(detailRequests).toBe(0);
        expect(screen.getByRole("link", { name: /Finished/ })).toHaveAttribute("href", "/boards?sprint=4");
    });

    it("retries a failed request and keeps the selected sprint", async () => {
        server.use(http.get(API_ENDPOINTS.TICKETS, () =>
            HttpResponse.json({ detail: "Unable to load tickets." }, { status: 503 }), { once: true }
        ));
        openOverview("/overview?sprint=6");
        expect(await screen.findByRole("alert")).toHaveTextContent("Unable to load tickets.");
        fireEvent.click(screen.getByText("Retry"));
        expect(await screen.findByText("Over capacity by 4 pts")).toBeVisible();
    });

    it.each(["DEVELOPER", "ENGINEERING_MANAGER", "PRODUCT_OWNER"] as const)(
        "uses sprint creation permission in the empty state for %s",
        async role => {
            saveSessionUser({ ...loginUser, role });
            server.use(http.get(API_ENDPOINTS.SPRINTS, () => HttpResponse.json([])));
            openOverview();
            expect(await screen.findByText("No sprints yet")).toBeVisible();
            expect(Boolean(screen.queryByText("Create sprint"))).toBe(role === "PRODUCT_OWNER");
        }
    );
});
