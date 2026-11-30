import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import API_ENDPOINTS from "../../../constants/apiEndPoints";
import { server } from "../../../tests/mocks/server";
import TeamBoards from "../teamBoards";
import { membershipsFixture, usersFixture } from "./teamBoards.fixtures";
import {
    resetTeamBoardsApiState,
    teamBoardsHandlers,
} from "./teamBoards.handlers";

async function openTicketEditor() {
    fireEvent.click(await screen.findByRole("button", {
        name: "#233 Fix token refresh error, 3 points",
    }));
    fireEvent.click(await screen.findByRole("button", { name: "Edit Ticket" }));
    return screen.findByRole("dialog");
}

describe("Team Boards", () => {
    beforeEach(() => {
        server.resetHandlers();
        resetTeamBoardsApiState();
        server.use(...teamBoardsHandlers);
    });

    it("renders the team board columns and sprint summary", async () => {
        render(<TeamBoards />);

        expect(await screen.findByText("Fix token refresh error")).toBeInTheDocument();
        expect(
            screen.getByRole("heading", { name: "Team Board" })
        ).toBeInTheDocument();
        expect(screen.getByLabelText("Team")).toHaveValue("10");
        expect(
            within(screen.getByLabelText("Team")).queryByRole("option", {
                name: "Archived",
            })
        ).not.toBeInTheDocument();
        expect(screen.getByLabelText("Sprint")).toHaveValue("5");
        expect(screen.getByText("0 / 21 pts")).toBeInTheDocument();
        expect(screen.getByText("21 / 37 pts")).toBeInTheDocument();
        expect(screen.getByText("16/11 – 29/11/2026")).toBeInTheDocument();
        expect(screen.getAllByRole("region")).toHaveLength(6);
        expect(screen.getByText("Fix token refresh error")).toBeInTheDocument();
        expect(screen.queryByText("Team members")).not.toBeInTheDocument();
        expect(screen.queryByRole("group", { name: "Team members" })).not.toBeInTheDocument();
    });

    it("renders epic, multiple assignees, unassigned tickets, and null estimates", async () => {
        render(<TeamBoards />);

        const epic = await screen.findByRole("button", {
            name: "#250 Consolidate platform services, not estimated",
        });
        expect(within(epic).getByText("EPIC")).toBeInTheDocument();
        expect(within(epic).getByText("Emma Rivera, Sofia Park")).toBeInTheDocument();
        expect(within(epic).getByText("Not estimated")).toBeInTheDocument();

        const unassigned = screen.getByRole("button", {
            name: "#251 Review deployment checklist, not estimated",
        });
        expect(within(unassigned).getByText("Unassigned")).toBeInTheDocument();
        expect(screen.getByText("21 / 37 pts")).toBeInTheDocument();
    });

    it("filters the board and capacity summary when a team is selected", async () => {
        render(<TeamBoards />);

        fireEvent.change(await screen.findByLabelText("Team"), {
            target: { value: "20" },
        });

        expect(await screen.findByText("Improve API rate limiting")).toBeInTheDocument();
        expect(screen.getByText("Verify password reset email")).toBeInTheDocument();
        expect(screen.queryByText("Fix token refresh error")).not.toBeInTheDocument();
        expect(screen.getByText("8 / 28 pts")).toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", {
            name: "#238 Improve API rate limiting, 5 points",
        }));
        const dialog = screen.getByRole("dialog");
        expect(within(dialog).getByText("Platform")).toBeInTheDocument();
        expect(within(dialog).getByText("QA")).toBeInTheDocument();
        expect(within(dialog).getByText("Owen Brooks")).toBeInTheDocument();
    });

    it("shows the selected sprint's tickets and progress", async () => {
        render(<TeamBoards />);

        fireEvent.change(await screen.findByLabelText("Sprint"), {
            target: { value: "4" },
        });

        expect(await screen.findByText("Add service health dashboard")).toBeInTheDocument();
        expect(screen.getAllByText("13 / 13 pts")).toHaveLength(2);
        expect(screen.queryByText("Fix token refresh error")).not.toBeInTheDocument();
        expect(screen.queryByText("Team members")).not.toBeInTheDocument();
    });

    it("shows an empty placeholder in each column when the selected board has no tickets", async () => {
        render(<TeamBoards />);

        fireEvent.change(await screen.findByLabelText("Team"), {
            target: { value: "20" },
        });
        expect(await screen.findByText("Improve API rate limiting")).toBeInTheDocument();
        fireEvent.change(await screen.findByLabelText("Sprint"), {
            target: { value: "4" },
        });

        await waitFor(() => {
            expect(screen.getAllByText("No tickets here")).toHaveLength(5);
        });
    });

    it("shows an empty state when the teams API returns no teams", async () => {
        server.use(
            http.get(API_ENDPOINTS.TEAMS, () => HttpResponse.json([]))
        );
        render(<TeamBoards />);

        expect(
            await screen.findByText("No active teams are available.")
        ).toBeInTheDocument();
    });

    it("shows an empty state when the sprints API returns no sprints", async () => {
        server.use(
            http.get(API_ENDPOINTS.SPRINTS, () => HttpResponse.json([]))
        );
        render(<TeamBoards />);

        expect(
            await screen.findByText("No sprints are available.")
        ).toBeInTheDocument();
    });

    it("shows ticket details as read-only", async () => {
        render(<TeamBoards />);

        fireEvent.click(await screen.findByRole("button", {
                name: "#233 Fix token refresh error, 3 points",
        }));

        const dialog = screen.getByRole("dialog");
        expect(
            within(dialog).getByRole("heading", {
                name: "Ticket #233 · Fix token refresh error",
            })
        ).toBeInTheDocument();
        expect(within(dialog).queryByLabelText("Status")).not.toBeInTheDocument();
        expect(within(dialog).getByText("Status")).toBeInTheDocument();
        expect(within(dialog).getByLabelText("Status is read only")).toBeInTheDocument();
        expect(within(dialog).getByRole("button", { name: "Edit Ticket" })).toBeInTheDocument();

        fireEvent.click(within(dialog).getByRole("button", { name: "Close modal" }));
        fireEvent.click(screen.getByRole("button", {
            name: "#241 Implement SSO authentication flow, 8 points",
        }));
        const storyDialog = screen.getByRole("dialog");
        expect(
            within(storyDialog).getByText(
                "EPIC #250 · Consolidate platform services"
            )
        ).toBeInTheDocument();
    });

    it("saves a dragged ticket's status to the API", async () => {
        let receivedPayload: unknown;
        server.use(
            http.patch(API_ENDPOINTS.TICKET_DETAIL(233), async ({ request }) => {
                receivedPayload = await request.json();
                return HttpResponse.json({ id: 233, status: "IN_PROGRESS" });
            })
        );
        render(<TeamBoards />);

        const ticket = await screen.findByRole("button", {
            name: "#233 Fix token refresh error, 3 points",
        });
        const inProgress = screen.getByRole("region", { name: "In Progress" });

        fireEvent.dragStart(ticket);
        fireEvent.dragOver(inProgress);
        fireEvent.drop(inProgress);

        expect(
            within(inProgress).getByRole("button", {
                name: "#233 Fix token refresh error, 3 points",
            })
        ).toBeInTheDocument();
        expect(await screen.findByText("Ticket #233 moved to In Progress."))
            .toHaveAttribute("role", "status");
        expect(receivedPayload).toEqual({ status: "IN_PROGRESS" });
        expect(screen.getByText("0 / 21 pts")).toBeInTheDocument();
    });

    it("shows progress while a ticket status update is pending", async () => {
        const updateControl: { finish?: () => void } = {};
        server.use(
            http.patch(API_ENDPOINTS.TICKET_DETAIL(233), () =>
                new Promise((resolve) => {
                    updateControl.finish = () =>
                        resolve(HttpResponse.json({ id: 233, status: "IN_PROGRESS" }));
                })
            )
        );
        render(<TeamBoards />);

        const ticket = await screen.findByRole("button", {
            name: "#233 Fix token refresh error, 3 points",
        });
        const inProgress = screen.getByRole("region", { name: "In Progress" });
        fireEvent.dragStart(ticket);
        fireEvent.dragOver(inProgress);
        fireEvent.drop(inProgress);

        try {
            await waitFor(() => expect(updateControl.finish).toBeDefined());
            expect(screen.getByText("Updating ticket status..."))
                .toHaveAttribute("role", "status");
        } finally {
            updateControl.finish?.();
        }

        expect(await screen.findByText("Ticket #233 moved to In Progress."))
            .toBeInTheDocument();
    });

    it("restores the previous ticket status and reports an error when saving fails", async () => {
        server.use(
            http.patch(`${API_ENDPOINTS.TICKETS}:ticketId/`, () =>
                HttpResponse.json(
                    { detail: "Unable to update ticket status." },
                    { status: 500 }
                )
            )
        );
        render(<TeamBoards />);

        const ticket = await screen.findByRole("button", {
            name: "#233 Fix token refresh error, 3 points",
        });
        fireEvent.dragStart(ticket);
        const done = screen.getByRole("region", { name: "Done" });
        fireEvent.dragOver(done);
        fireEvent.drop(done);

        expect(await screen.findByRole("alert")).toHaveTextContent(
            "Unable to update ticket status."
        );
        expect(
            within(screen.getByRole("region", { name: "To Do" })).getByRole(
                "button",
                { name: "#233 Fix token refresh error, 3 points" }
            )
        ).toBeInTheDocument();
    });

    it("opens the edit form and persists ticket changes", async () => {
        render(<TeamBoards />);

        const dialog = await openTicketEditor();
        fireEvent.change(within(dialog).getByLabelText("Title *"), {
            target: { value: "Fix token refresh handling" },
        });
        fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));

        expect(await screen.findByText("Fix token refresh handling")).toBeInTheDocument();
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    it("keeps a valid existing assignee selected", async () => {
        render(<TeamBoards />);

        const dialog = await openTicketEditor();

        expect(within(dialog).getByText("Emma Rivera")).toBeInTheDocument();
        expect(within(dialog).queryByRole("alert")).not.toBeInTheDocument();
        expect(within(dialog).getByRole("button", { name: "Save" })).toBeEnabled();
    });

    it("warns and prevents saving when changing teams makes an existing assignee ineligible", async () => {
        const patchTicket = vi.fn();
        server.use(
            http.patch(API_ENDPOINTS.TICKET_DETAIL(233), async ({ request }) => {
                patchTicket(await request.json());
                return HttpResponse.json({});
            })
        );
        render(<TeamBoards />);

        const dialog = await openTicketEditor();
        fireEvent.click(within(dialog).getByRole("button", { name: "Remove Platform" }));

        const warning = await within(dialog).findByRole("alert");
        expect(warning).toHaveTextContent("Emma Rivera");
        expect(warning).toHaveTextContent("active Developers");

        const saveButton = within(dialog).getByRole("button", { name: "Save" });
        expect(saveButton).toBeDisabled();
        const form = saveButton.closest("form");
        expect(form).not.toBeNull();
        if (form) fireEvent.submit(form);
        expect(patchTicket).not.toHaveBeenCalled();
    });

    it("allows saving after removing an ineligible existing assignee", async () => {
        render(<TeamBoards />);

        const dialog = await openTicketEditor();
        fireEvent.click(within(dialog).getByRole("button", { name: "Remove Platform" }));
        expect(await within(dialog).findByRole("alert")).toHaveTextContent("Emma Rivera");

        fireEvent.click(within(dialog).getByRole("button", { name: "Remove Emma Rivera" }));

        expect(within(dialog).queryByRole("alert")).not.toBeInTheDocument();
        fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
        await waitFor(() => {
            expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        });
    });

    it("combines eligible developers from multiple teams without duplicate options", async () => {
        server.use(
            http.get(API_ENDPOINTS.USERS, () => HttpResponse.json([
                ...usersFixture,
                {
                    ...usersFixture[0],
                    id: 107,
                    username: "inactive.dev",
                    first_name: "Inactive",
                    last_name: "Developer",
                    is_active: false,
                },
                {
                    ...usersFixture[0],
                    id: 108,
                    username: "active.manager",
                    first_name: "Active",
                    last_name: "Manager",
                    role: "ENGINEERING_MANAGER",
                },
            ])),
            http.get("/api/memberships/", ({ request }) => {
                const sprint = Number(new URL(request.url).searchParams.get("sprint"));
                return HttpResponse.json([
                    ...membershipsFixture,
                    { id: 9, user: 107, team: 10, sprint: 5, role: "DEVELOPER" },
                    { id: 10, user: 108, team: 20, sprint: 5, role: "DEVELOPER" },
                ].filter((membership) => membership.sprint === sprint));
            })
        );
        render(<TeamBoards />);

        const dialog = await openTicketEditor();
        fireEvent.change(within(dialog).getByLabelText("Add team"), {
            target: { value: "20" },
        });

        const assigneeSelect = within(dialog).getByLabelText("Add assignee");
        expect(within(assigneeSelect).getByRole("option", { name: "Sofia Park" }))
            .toBeInTheDocument();
        expect(within(assigneeSelect).getAllByRole("option", { name: "Owen Brooks" }))
            .toHaveLength(1);
        expect(within(assigneeSelect).getByRole("option", { name: "Ava Patel" }))
            .toBeInTheDocument();
        expect(within(assigneeSelect).queryByRole("option", { name: "Inactive Developer" }))
            .not.toBeInTheDocument();
        expect(within(assigneeSelect).queryByRole("option", { name: "Active Manager" }))
            .not.toBeInTheDocument();
        expect(within(assigneeSelect).queryByRole("option", { name: "Emma Rivera" }))
            .not.toBeInTheDocument();
    });

    it("does not exclude a team member for an absence overlapping the sprint", async () => {
        const absenceRequest = vi.fn();
        server.use(
            http.get(API_ENDPOINTS.USER_ABSENCES(102), () => {
                absenceRequest();
                return HttpResponse.json([{
                    id: 1,
                    user: 102,
                    start_date: "2026-11-20",
                    end_date: "2026-11-26",
                    reason: "Leave",
                    hours: null,
                }]);
            })
        );
        render(<TeamBoards />);

        const dialog = await openTicketEditor();
        expect(
            within(within(dialog).getByLabelText("Add assignee"))
                .getByRole("option", { name: "Sofia Park" })
        ).toBeInTheDocument();
        expect(absenceRequest).not.toHaveBeenCalled();
    });

    it("does not offer ticket deletion in the edit form", async () => {
        render(<TeamBoards />);

        fireEvent.click(await screen.findByRole("button", {
            name: "#233 Fix token refresh error, 3 points",
        }));
        fireEvent.click(screen.getByRole("button", { name: "Edit Ticket" }));
        expect(
            within(screen.getByRole("dialog")).queryByRole("button", {
                name: "Delete Ticket",
            })
        ).not.toBeInTheDocument();
    });

    it("displays an API error when tickets cannot be loaded", async () => {
        server.use(
            http.get(API_ENDPOINTS.TICKETS, () =>
                HttpResponse.json({ detail: "Unable to load tickets." }, { status: 500 })
            )
        );

        render(<TeamBoards />);

        expect(await screen.findByRole("alert")).toHaveTextContent(
            "Unable to load tickets."
        );
    });
});
