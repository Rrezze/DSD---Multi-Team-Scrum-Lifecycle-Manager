import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import API_ENDPOINTS from "../../../constants/apiEndPoints";
import { server } from "../../../tests/mocks/server";
import TeamBoards from "../teamBoards";
import {
    resetTeamBoardsApiState,
    teamBoardsHandlers,
} from "./teamBoards.handlers";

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
        expect(screen.getByText("0 / 21 pts")).toBeInTheDocument();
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

        fireEvent.click(await screen.findByRole("button", {
            name: "#233 Fix token refresh error, 3 points",
        }));
        fireEvent.click(screen.getByRole("button", { name: "Edit Ticket" }));

        const dialog = screen.getByRole("dialog");
        fireEvent.change(within(dialog).getByLabelText("Title *"), {
            target: { value: "Fix token refresh handling" },
        });
        fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));

        expect(await screen.findByText("Fix token refresh handling")).toBeInTheDocument();
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    it("confirms ticket deletion and refreshes the board", async () => {
        const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
        render(<TeamBoards />);

        fireEvent.click(await screen.findByRole("button", {
            name: "#233 Fix token refresh error, 3 points",
        }));
        fireEvent.click(screen.getByRole("button", { name: "Edit Ticket" }));
        fireEvent.click(
            within(screen.getByRole("dialog")).getByRole("button", {
                name: "Delete Ticket",
            })
        );

        expect(confirm).toHaveBeenCalledOnce();

        // Wait until the deleted ticket disappears after the board refreshes.
        await waitFor(() => {
            expect(
                screen.queryByRole("button", {
                    name: "#233 Fix token refresh error, 3 points",
                })
            ).not.toBeInTheDocument();
        });

        confirm.mockRestore();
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
