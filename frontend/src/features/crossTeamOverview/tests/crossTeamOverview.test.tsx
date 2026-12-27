import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { delay, http, HttpResponse } from "msw";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(new Date("2026-12-07T10:00:00Z"));
        sessionStorage.clear();
        saveSessionUser(loginUser);
        server.use(...overviewHandlers);
    });

    afterEach(() => {
        vi.useRealTimers();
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
        expect(screen.getByText("Done/Planned")).toBeVisible();
        expect(screen.getByText("Tickets assigned to more than one team.")).toBeVisible();
        expect(screen.queryByText(/marked with/)).not.toBeInTheDocument();
        const summary = within(screen.getByRole("region", { name: "Sprint workload" }));
        expect(summary.getByText("5 pts")).toBeVisible();
        expect(summary.getByText("3 pts")).toBeVisible();
        expect(summary.getByText("1 ticket · 8 pts")).toBeVisible();
        expect(screen.getByText("3 / 8")).toBeVisible();
        expect(screen.getByText("0 / 7")).toBeVisible();
        expect(screen.getByRole("link", { name: /Unassigned/i })).toHaveAttribute("href", "/sprints?view=overview");
        expect(screen.getByRole("link", { name: /Integration/ })).toHaveAttribute("href", "/boards?sprint=5&team=2");
    });

    it("counts unestimated unassigned tickets even when their points total zero", async () => {
        server.use(http.get(API_ENDPOINTS.TICKETS, () => HttpResponse.json(
            [11, 12, 13].map(id => ({
                ...sharedTicket, id, status: "TODO", teams: [], estimate_points: null,
            }))
        )));
        openOverview();
        const metric = await screen.findByRole("link", { name: /Unassigned/i });
        expect(within(metric).getByText("3 tickets · 0 pts")).toBeVisible();
        expect(screen.getByText("No shared tickets in this sprint.")).toBeVisible();
    });

    it("opens the full Sprint Planning overview for a developer with a saved details view", async () => {
        sessionStorage.setItem("scrumflow.sprintPlanning.viewMode", "planning");
        sessionStorage.setItem("scrumflow.sprintPlanning.viewModeRole", "DEVELOPER");
        sessionStorage.setItem("scrumflow.sprintPlanning.selectedSprintId", "5");
        sessionStorage.setItem("scrumflow.sprintPlanning.selectedSprintRole", "DEVELOPER");
        const unassigned = { ...overviewTickets[2], title: "Unassigned sprint ticket" };
        server.use(
            http.get(API_ENDPOINTS.TICKETS, ({ request }) => {
                const sprint = new URL(request.url).searchParams.get("sprint");
                return HttpResponse.json(sprint === "none" ? [] : [sharedTicket, unassigned]);
            }),
            http.get(`${API_ENDPOINTS.USER_DETAIL(loginUser.id)}teams/`, () => HttpResponse.json([{ id: 1, name: "Platform" }])),
        );
        openOverview();
        fireEvent.click(await screen.findByRole("link", { name: /Unassigned/i }));
        expect(await screen.findByRole("heading", { name: "Sprint Planning Overview" })).toBeVisible();
        const column = await screen.findByRole("region", { name: "Sprint 5" });
        expect(await within(column).findByText(unassigned.title)).toBeVisible();
        expect(within(column).getByText("Unassigned")).toBeVisible();
    });

    it("opens another team's board read-only for a developer", async () => {
        const other = { ...overviewTickets[3], title: "Other team's ticket" };
        server.use(
            http.get(API_ENDPOINTS.TICKETS, ({ request }) => {
                const team = new URL(request.url).searchParams.get("team");
                return HttpResponse.json(team === "2" ? [other] : overviewTickets);
            }),
            http.get(`${API_ENDPOINTS.USER_DETAIL(loginUser.id)}teams/`, () => HttpResponse.json([{ id: 1, name: "Platform" }])),
            http.get("/api/memberships/", () => HttpResponse.json([])),
            http.get(`${API_ENDPOINTS.TEAMS}running/`, () => HttpResponse.json([])),
        );
        openOverview();
        fireEvent.click(await screen.findByRole("link", { name: /Integration/ }));
        expect(await screen.findByRole("heading", { name: "Team Board" })).toBeVisible();
        const ticket = await screen.findByRole("button", { name: /Other team's ticket/ });
        expect(screen.getByRole("combobox", { name: "Team" })).toHaveValue("2");
        expect(screen.getByLabelText("Sprint")).toHaveValue("5");
        expect(ticket).toHaveAttribute("draggable", "false");
        fireEvent.click(ticket);
        expect(within(await screen.findByRole("dialog")).queryByRole("button", { name: "Edit Ticket" })).not.toBeInTheDocument();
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
        const panel = screen.getByRole("heading", { name: "Shared tickets" }).closest("section")!;
        const dialogElement = await screen.findByRole("dialog");
        expect(panel).not.toContainElement(dialogElement);
        const dialog = within(dialogElement);
        expect(dialog.getByText("Latest ticket description")).toBeVisible();
        expect(dialog.getByText("Priority")).toBeVisible();
        expect(dialog.getByText("High")).toBeVisible();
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
        expect(screen.queryByText("Loading ticket #1...")).not.toBeInTheDocument();
        expect(screen.getByRole("group", { name: "Shared tickets" })).toHaveAttribute("aria-busy", "true");
        expect(card).toBeDisabled();
        expect(otherCard).toBeDisabled();
        fireEvent.click(card);
        fireEvent.click(otherCard);
        expect(await screen.findByRole("alert")).toHaveTextContent("Unable to load ticket details.");
        expect(detailRequests).toBe(1);
        expect(card).toBeEnabled();
        expect(otherCard).toBeEnabled();
        expect(screen.getByRole("group", { name: "Shared tickets" })).toHaveAttribute("aria-busy", "false");
        fireEvent.click(card);
        expect(within(await screen.findByRole("dialog")).getByText("Latest ticket description")).toBeVisible();
        await waitFor(() => expect(card).toBeEnabled());
    });

    it("retains the overview while another sprint loads and prevents stale interactions", async () => {
        server.use(http.get(API_ENDPOINTS.TICKETS, async ({ request }) => {
            const sprint = Number(new URL(request.url).searchParams.get("sprint"));
            if (sprint === 6) {
                await delay(150);
                return HttpResponse.json([{ ...sharedTicket, sprint, teams: [2], estimate_points: 29 }]);
            }
            return HttpResponse.json(overviewTickets);
        }));
        openOverview();
        const card = await screen.findByRole("button", { name: /#1 Implement login/ });
        const summary = screen.getByRole("region", { name: "Sprint workload" });
        const content = summary.parentElement!;

        selectSprint("Sprint 6");

        expect(summary).toBeInTheDocument();
        expect(content).toHaveAttribute("aria-busy", "true");
        expect(content).toHaveAttribute("inert");
        expect(card).toBeDisabled();
        expect(screen.getByRole("status")).toHaveTextContent("Updating sprint overview...");
        expect(screen.getByRole("status")).toHaveAttribute("data-visible", "false");
        expect(screen.queryByText("Loading sprint overview...")).not.toBeInTheDocument();

        expect(await screen.findByText("Over capacity by 4 pts")).toBeVisible();
        expect(screen.getByRole("region", { name: "Sprint workload" })).toBe(summary);
        expect(content).toHaveAttribute("aria-busy", "false");
        expect(content).not.toHaveAttribute("inert");
        expect(screen.queryByText("Updating sprint overview...")).not.toBeInTheDocument();
        expect(screen.getByRole("link", { name: /Unassigned/i })).toHaveAttribute("href", "/sprints?view=overview");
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
        expect(screen.getByText("Planned/Capacity")).toBeVisible();
        expect(screen.queryByText("Done/Planned")).not.toBeInTheDocument();
        expect(screen.getByText("No shared tickets in this sprint.")).toBeVisible();
        expect(screen.getByRole("link", { name: /Unassigned/i })).toHaveAttribute("href", "/sprints?view=overview");
        selectSprint("Sprint 4");
        const history = within(await screen.findByRole("group", { name: "Sprint tickets" }));
        expect(history.getAllByRole("button")).toHaveLength(4);
        expect(history.getByRole("button", { name: /Single-team history.*Back to backlog/ })).toBeVisible();
        const unassigned = history.getByRole("button", { name: /Unassigned history.*Unassigned.*Moved to Sprint 6/ });
        expect(unassigned).toBeVisible();
        expect(history.getByRole("button", { name: /Completed history.*DONE/ })).toBeVisible();
        // Sprint Planning doesn't list finished sprints, so there is nothing to open.
        const workload = within(screen.getByRole("region", { name: "Sprint workload" }));
        expect(workload.getByText("Unassigned")).toBeVisible();
        expect(workload.queryByRole("link", { name: /Unassigned/i })).not.toBeInTheDocument();
        fireEvent.click(history.getByText("Moved to Sprint 5"));
        expect(history.getByText("Back to backlog")).toBeVisible();
        const dialog = within(screen.getByRole("dialog"));
        expect(dialog.getByText(sharedTicket.description)).toBeVisible();
        expect(dialog.getByText("Priority")).toBeVisible();
        expect(dialog.getByText("High")).toBeVisible();
        expect(detailRequests).toBe(0);
        expect(dialog.queryByText("Edit Ticket")).not.toBeInTheDocument();
        fireEvent.click(dialog.getByText("Cancel"));
        fireEvent.click(unassigned);
        expect(within(await screen.findByRole("dialog")).getByText("No teams assigned")).toBeVisible();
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
