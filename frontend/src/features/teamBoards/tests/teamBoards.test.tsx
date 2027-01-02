import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { delay, http, HttpResponse } from "msw";
import API_ENDPOINTS from "../../../constants/apiEndPoints";
import modalStyles from "../../../components/modal/Modal.module.css";
import buttonStyles from "../../../components/button/Button.module.css";
import { server } from "../../../tests/mocks/server";
import { AuthProvider } from "../../authentication/authContext";
import { saveSessionUser } from "../../authentication/authenticationSession";
import TeamBoards from "../teamBoards";
import { boardColumns } from "../components/boardColumn/boardColumn";
import { getTeamBoardTickets } from "../teamBoardsApi";
import {
    membershipsFixture,
    sprintsFixture,
    teamsFixture,
    ticketsFixture,
    usersFixture,
} from "./teamBoards.fixtures";
import {
    resetTeamBoardsApiState,
    teamBoardsHandlers,
} from "./teamBoards.handlers";

function renderTeamBoards(
    role: "PRODUCT_OWNER" | "ENGINEERING_MANAGER" | "DEVELOPER" = "DEVELOPER",
    userId = 103
) {
    saveSessionUser({
        id: userId,
        username: `board-${role.toLowerCase()}`,
        first_name: "Board",
        last_name: "User",
        role,
    });
    return render(<TeamBoards />, { wrapper: AuthProvider });
}

async function openTicketEditor(
    ticket = {
        id: 233,
        title: "Fix token refresh error",
        points: 3,
    },
) {
    fireEvent.click(await screen.findByRole("button", {
        name: `#${ticket.id} ${ticket.title}, ${ticket.points} points`,
    }));
    fireEvent.click(await screen.findByRole("button", { name: "Edit Ticket" }));
    await waitFor(() => {
        expect(screen.getByLabelText("Title *")).toHaveValue(ticket.title);
    });
    return screen.getByRole("dialog");
}

describe("Team Boards", () => {
    beforeEach(() => {
        server.resetHandlers();
        resetTeamBoardsApiState();
        server.use(...teamBoardsHandlers);
        sessionStorage.clear();
    });

    it("shows the loading spinner while the board loads", async () => {
        // Slow response, then the usual handler answers.
        server.use(http.get(API_ENDPOINTS.SPRINTS, async () => { await delay(600); }));
        renderTeamBoards();

        expect(await screen.findByText("Loading team board...")).toBeInTheDocument();
        expect(screen.queryByText("No teams found")).not.toBeInTheDocument();
        expect(screen.queryByText("No sprints found")).not.toBeInTheDocument();
        await waitFor(() =>
            expect(screen.queryByText("Loading team board...")).not.toBeInTheDocument()
        );
        expect(screen.getByText("Fix token refresh error")).toBeInTheDocument();
    });

    it("renders the team board columns and sprint summary", async () => {
        renderTeamBoards();

        expect(await screen.findByText("Fix token refresh error")).toBeInTheDocument();
        expect(
            screen.getByRole("heading", { name: "Team Board" })
        ).toBeInTheDocument();
        expect(screen.getByText("Platform", { exact: true })).toBeInTheDocument();
        expect(screen.getByRole("combobox", { name: "Team" })).toHaveValue("10");
        expect(screen.getByLabelText("Sprint")).toHaveValue("5");
        // expect(screen.getByText("0 / 21 pts")).toBeInTheDocument();
        // expect(screen.getByText("21 / 37 pts")).toBeInTheDocument();
        expect(screen.getByText("16/11/2026 – 29/11/2026")).toBeInTheDocument();
        expect(screen.getAllByRole("region").map((region) =>
            region.getAttribute("aria-label")
        )).toEqual(["To Do", "In Progress", "Waiting for QA", "In QA", "Done"]);
        expect(screen.getByText("Fix token refresh error")).toBeInTheDocument();
        expect(screen.queryByText("Team members")).not.toBeInTheDocument();
        expect(screen.queryByRole("group", { name: "Team members" })).not.toBeInTheDocument();
    });

    it("renders the board layout and keeps capacity units stable during the first load", async () => {
        let ticketsLoaded = false;
        server.use(
            http.get(API_ENDPOINTS.TICKETS, async ({ request }) => {
                await delay(500);
                ticketsLoaded = true;
                const url = new URL(request.url);
                const teamId = Number(url.searchParams.get("team"));
                const sprintId = Number(url.searchParams.get("sprint"));
                return HttpResponse.json(
                    ticketsFixture.filter((ticket) =>
                        ticket.sprint === sprintId && ticket.teams.includes(teamId)
                    )
                );
            })
        );
        renderTeamBoards("ENGINEERING_MANAGER");

        const capacityUnits = screen.getAllByText("pts", { exact: true });
        expect(capacityUnits).toHaveLength(2);
        const todoColumn = await screen.findByRole("region", { name: "To Do" });
        expect(ticketsLoaded).toBe(false);

        expect(await screen.findByText("Fix token refresh error")).toBeInTheDocument();
        expect(screen.getByRole("region", { name: "To Do" })).toBe(todoColumn);
        expect(screen.getAllByText("pts", { exact: true })).toEqual(capacityUnits);
    });

    it("refreshes users, sprints, and teams when the page regains focus", async () => {
        let refreshed = false;
        const refreshedTeams = teamsFixture.map((team) =>
            team.id === 10 ? { ...team, name: "Platform Reloaded" } : team
        );
        const refreshedUsers = usersFixture.map((user) =>
            user.id === 101
                ? { ...user, first_name: "Taylor", last_name: "Rivers" }
                : user
        );
        const refreshedSprints = sprintsFixture.map((sprint) =>
            sprint.id === 5
                ? { ...sprint, start_date: "2026-11-17", end_date: "2026-11-30" }
                : sprint
        );
        server.use(
            http.get(API_ENDPOINTS.TEAMS, ({ request }) => {
                const url = new URL(request.url);
                const teams = refreshed ? refreshedTeams : teamsFixture;
                return HttpResponse.json(
                    url.searchParams.has("sprint")
                        ? teams.filter((team) => team.id === 10 || team.id === 20)
                        : teams
                );
            }),
            http.get(API_ENDPOINTS.USERS, async () => {
                if (refreshed) await delay(100);
                return HttpResponse.json(refreshed ? refreshedUsers : usersFixture);
            }),
            http.get(API_ENDPOINTS.SPRINTS, () =>
                HttpResponse.json(refreshed ? refreshedSprints : sprintsFixture)
            )
        );
        renderTeamBoards();

        expect(await screen.findByRole("option", { name: "Platform" }))
            .toBeInTheDocument();
        expect(await screen.findByText("16/11/2026 – 29/11/2026"))
            .toBeInTheDocument();

        refreshed = true;
        window.dispatchEvent(new Event("focus"));

        expect(await screen.findByRole("option", { name: "Platform Reloaded" }))
            .toBeInTheDocument();
        expect(await screen.findByText("17/11/2026 – 30/11/2026"))
            .toBeInTheDocument();
        expect(await screen.findByLabelText("Assigned to Taylor Rivers"))
            .toBeInTheDocument();
    });

    it("uses the full team directory for ticket names but keeps the selector sprint-scoped", async () => {
        server.use(
            http.get(API_ENDPOINTS.TEAMS, ({ request }) => {
                const url = new URL(request.url);
                return HttpResponse.json(
                    url.searchParams.has("sprint")
                        ? teamsFixture.filter((team) => team.id !== 30)
                        : teamsFixture
                );
            }),
            http.get(API_ENDPOINTS.TICKETS, ({ request }) => {
                const url = new URL(request.url);
                const teamId = Number(url.searchParams.get("team"));
                const sprintId = Number(url.searchParams.get("sprint"));
                return HttpResponse.json(
                    ticketsFixture
                        .filter(
                            (ticket) =>
                                ticket.sprint === sprintId &&
                                ticket.teams.includes(teamId)
                        )
                        .map((ticket) =>
                            ticket.id === 233
                                ? { ...ticket, teams: [10, 30] }
                                : ticket
                        )
                );
            }),
            http.get(API_ENDPOINTS.TICKET_DETAIL(233), () =>
                HttpResponse.json({ ...ticketsFixture[0], teams: [10, 30] })
            )
        );
        renderTeamBoards();

        const teamSelector = await screen.findByRole("combobox", { name: "Team" });
        expect(
            within(teamSelector).queryByRole("option", { name: "Archived" })
        ).not.toBeInTheDocument();

        fireEvent.click(await screen.findByRole("button", {
            name: "#233 Fix token refresh error, 3 points",
        }));
        const details = await screen.findByRole("dialog");
        expect(within(details).getByText("Archived")).toBeInTheDocument();
        fireEvent.click(within(details).getByRole("button", { name: "Edit Ticket" }));

        await waitFor(() => {
            expect(screen.getByLabelText("Title *"))
                .toHaveValue("Fix token refresh error");
        });
        const editor = screen.getByRole("dialog");
        expect(within(editor).getByText("Archived")).toBeInTheDocument();
        expect(
            within(editor).getByLabelText("Add team")
        ).not.toHaveTextContent("Archived");
    });

    it("renders epic, multiple assignees, unassigned tickets, and null estimates", async () => {
        renderTeamBoards();

        const epic = await screen.findByRole("button", {
            name: "#250 Consolidate platform services, not estimated",
        });
        expect(within(epic).getByText("EPIC")).toBeInTheDocument();
        expect(within(epic).getByText("Not estimated")).toBeInTheDocument();
        const multipleAssignments = within(epic).getByLabelText("2 assignments");
        expect(multipleAssignments).toHaveTextContent("2");
        expect(multipleAssignments).toHaveAttribute(
            "title",
            "Emma Rivera\nSofia Park"
        );

        const unassigned = screen.getByRole("button", {
            name: "#251 Review deployment checklist, not estimated",
        });
        expect(unassigned).toHaveAttribute("data-assignment-state", "unassigned");
        // expect(within(unassigned).getByText("Unassigned")).toBeInTheDocument();
        // expect(within(unassigned).getByLabelText("Unassigned")).toHaveAttribute(
        //     "data-assignment-state",
        //     "unassigned"
        // );
        // expect(within(unassigned).getByLabelText("Unassigned")).toHaveTextContent("-");
        // expect(screen.getByText("21 / 37 pts")).toBeInTheDocument();
    });

    it("displays High, Medium, and Low priorities on team board cards", async () => {
        renderTeamBoards();

        for (const [ticketName, priority] of [
            ["Fix token refresh error", "High"],
            ["Add audit trail to admin actions", "Medium"],
            ["Implement SSO authentication flow", "Low"],
        ]) {
            const card = await screen.findByRole("button", {
                name: new RegExp(ticketName),
            });
            expect(within(card).getByText(priority)).toBeInTheDocument();
        }
    });

    it("keeps a board ticket visible when priority_level is missing", async () => {
        const { priority_level: _priorityLevel, ...ticketWithoutPriority } = ticketsFixture[0];
        server.use(
            http.get(API_ENDPOINTS.TICKETS, () =>
                HttpResponse.json([ticketWithoutPriority])
            )
        );
        renderTeamBoards();

        const card = await screen.findByRole("button", {
            name: "#233 Fix token refresh error, 3 points",
        });
        expect(within(card).getByText("-", { exact: true })).toBeInTheDocument();
    });

    it("does not render the shared-team icon on any team board card", async () => {
        const completedBug = {
            ...ticketsFixture[0],
            id: 3,
            title: "Completed bug ticket",
            status: "DONE" as const,
            teams: [10, 20],
        };
        server.use(
            http.get(API_ENDPOINTS.TICKETS, () =>
                HttpResponse.json([completedBug, ticketsFixture[4]])
            )
        );
        renderTeamBoards();

        const bugCard = await screen.findByRole("button", {
            name: "#3 Completed bug ticket, 3 points",
        });
        expect(
            within(bugCard).queryByLabelText("Shared with multiple teams")
        ).not.toBeInTheDocument();

        const sharedTaskCard = screen.getByRole("button", {
            name: "#238 Improve API rate limiting, 5 points",
        });
        expect(
            within(sharedTaskCard).queryByLabelText("Shared with multiple teams")
        ).not.toBeInTheDocument();
    });

    it("highlights tickets assigned to the logged-in user", async () => {
        renderTeamBoards();

        const ownTicket = await screen.findByRole("button", {
            name: "#241 Implement SSO authentication flow, 8 points",
        });
        const otherTicket = screen.getByRole("button", {
            name: "#233 Fix token refresh error, 3 points",
        });
        const unassignedTicket = screen.getByRole("button", {
            name: "#251 Review deployment checklist, not estimated",
        });

        expect(ownTicket).toHaveAttribute("data-assignment-state", "current-user");
        expect(otherTicket).toHaveAttribute("data-assignment-state", "assigned");
        expect(unassignedTicket).toHaveAttribute("data-assignment-state", "unassigned");
        expect(within(ownTicket).getByLabelText("Assigned to Maya Chen")).toHaveAttribute(
            "data-assignment-state",
            "current-user"
        );
        expect(within(otherTicket).getByLabelText("Assigned to Emma Rivera")).toHaveAttribute(
            "data-assignment-state",
            "assigned"
        );
    });

    it("caps multiple-assignee tooltips at seven people", async () => {
        server.use(
            http.get(API_ENDPOINTS.TICKETS, ({ request }) => {
                const url = new URL(request.url);
                const teamId = Number(url.searchParams.get("team"));
                const sprintId = Number(url.searchParams.get("sprint"));
                return HttpResponse.json(
                    ticketsFixture
                        .filter((ticket) =>
                            ticket.sprint === sprintId && ticket.teams.includes(teamId)
                        )
                        .map((ticket) =>
                            ticket.id === 250
                                ? {
                                    ...ticket,
                                    assignees: [101, 102, 103, 104, 105, 106, 107, 108],
                                    teams: [10, 20],
                                }
                                : ticket
                        )
                );
            })
        );
        renderTeamBoards();

        const epic = await screen.findByRole("button", {
            name: "#250 Consolidate platform services, not estimated",
        });
        const assignments = within(epic).getByLabelText("8 assignments");
        const tooltipEntries = assignments.getAttribute("title")?.split("\n") ?? [];

        expect(assignments).toHaveTextContent("8");
        expect(tooltipEntries).toEqual([
            "Emma Rivera",
            "Sofia Park",
            "Maya Chen",
            "Jacob Lee",
            "Owen Brooks",
            "Ava Patel",
            "User #107",
        ]);
    });

    it("truncates long ticket titles on board cards and keeps the full title available", async () => {
        const longTitle = "x".repeat(80);
        server.use(
            http.get(API_ENDPOINTS.TICKETS, ({ request }) => {
                const url = new URL(request.url);
                const teamId = Number(url.searchParams.get("team"));
                const sprintId = Number(url.searchParams.get("sprint"));
                return HttpResponse.json(
                    ticketsFixture
                        .filter((ticket) =>
                            ticket.sprint === sprintId && ticket.teams.includes(teamId)
                        )
                        .map((ticket) =>
                            ticket.id === 233 ? { ...ticket, title: longTitle } : ticket
                        )
                );
            })
        );
        renderTeamBoards();

        const card = await screen.findByRole("button", {
            name: `#233 ${longTitle}, 3 points`,
        });
        const displayedTitle = within(card).getByText(`${"x".repeat(69)}…`);
        expect(displayedTitle).toHaveAttribute("title", longTitle);
    });

    it("lists only the teams of the selected sprint", async () => {
        let requestedSprint: string | null = null;
        server.use(
            http.get(API_ENDPOINTS.TEAMS, ({ request }) => {
                requestedSprint = new URL(request.url).searchParams.get("sprint");
                return HttpResponse.json([teamsFixture[0]]);
            })
        );
        renderTeamBoards("ENGINEERING_MANAGER");

        const teamSelector = await screen.findByLabelText("Team");
        expect(requestedSprint).toBe("5");
        expect(
            within(teamSelector).getAllByRole("option").map((option) => option.textContent)
        ).toEqual(["Platform"]);
    });

    it("defaults to the logged-in user's team and allows selecting another team", async () => {
        renderTeamBoards("DEVELOPER", 106);

        expect(await screen.findByText("Verify password reset email")).toBeInTheDocument();
        expect(screen.getByText("QA", { exact: true })).toBeInTheDocument();
        expect(screen.queryByText("Fix token refresh error")).not.toBeInTheDocument();
        const teamSelector = screen.getByRole("combobox", { name: "Team" });
        expect(teamSelector).toHaveValue("20");
        expect(within(teamSelector).getByRole("option", { name: "Platform" }))
            .toBeInTheDocument();
    });

    it("shows other teams' boards read-only to developers", async () => {
        renderTeamBoards("DEVELOPER", 103);

        expect(await screen.findByText("Fix token refresh error")).toBeInTheDocument();
        const teamSelector = await screen.findByRole("combobox", { name: "Team" });
        expect(teamSelector).toHaveValue("10");
        fireEvent.change(teamSelector, { target: { value: "20" } });

        const ticket = await screen.findByRole("button", {
            name: "#245 Verify password reset email, 3 points",
        });
        expect(ticket).toHaveAttribute("draggable", "false");

        fireEvent.click(ticket);
        const details = await screen.findByRole("dialog");
        expect(within(details).queryByRole("button", { name: "Edit Ticket" }))
            .not.toBeInTheDocument();
        fireEvent.click(details.parentElement!);

        fireEvent.dragStart(ticket);
        const inProgress = screen.getByRole("region", { name: "In Progress" });
        fireEvent.dragOver(inProgress);
        fireEvent.drop(inProgress);

        expect((await getTeamBoardTickets(20, 5))
            .find((item) => item.id === 245)?.status).toBe("TODO");
    });

    it.each(["PRODUCT_OWNER", "ENGINEERING_MANAGER"] as const)(
        "allows %s to select a team",
        async (role) => {
            renderTeamBoards(role);
            const teamSelector = await screen.findByLabelText("Team");

            expect(teamSelector).toHaveValue("10");
            fireEvent.change(teamSelector, { target: { value: "20" } });

            expect(await screen.findByText("Verify password reset email")).toBeInTheDocument();
            expect(screen.getByLabelText("Team")).toHaveValue("20");
            expect(screen.queryByText("Fix token refresh error")).not.toBeInTheDocument();
        }
    );

    describe("selected team when the sprint changes (S5-U9)", () => {
        // Sprint 4 has other teams than sprint 5.
        function useSprintFourTeams(teamIds: number[]) {
            server.use(
                http.get(API_ENDPOINTS.TEAMS, ({ request }) => {
                    const sprint = new URL(request.url).searchParams.get("sprint");
                    return HttpResponse.json(sprint === "4"
                        ? teamIds.map((id) => teamsFixture.find((team) => team.id === id))
                        : teamsFixture);
                })
            );
        }

        async function selectTeam(teamId: string) {
            await screen.findByText("Fix token refresh error");
            fireEvent.change(screen.getByLabelText("Team"), { target: { value: teamId } });
            await screen.findByText("Verify password reset email");
        }

        async function selectSprintFour() {
            fireEvent.change(screen.getByLabelText("Sprint"), { target: { value: "4" } });
            await screen.findByRole("region", { name: "Sprint report" });
        }

        it.each(["PRODUCT_OWNER", "ENGINEERING_MANAGER", "DEVELOPER"] as const)(
            "keeps the team %s selected",
            async (role) => {
                renderTeamBoards(role);
                await selectTeam("20");

                await selectSprintFour();
                expect(screen.getByLabelText("Team")).toHaveValue("20");
                // Platform has tickets in sprint 4, QA has none.
                expect(screen.queryByText("Add service health dashboard")).not.toBeInTheDocument();

                fireEvent.change(screen.getByLabelText("Sprint"), { target: { value: "5" } });
                expect(await screen.findByText("Verify password reset email")).toBeInTheDocument();
                expect(screen.getByLabelText("Team")).toHaveValue("20");
            }
        );

        it("opens the developer's own team if the selected team isn't in the new sprint", async () => {
            useSprintFourTeams([30, 10]);
            renderTeamBoards("DEVELOPER", 103);
            await selectTeam("20");

            await selectSprintFour();
            expect(screen.getByLabelText("Team")).toHaveValue("10");
            expect(screen.getByText("Add service health dashboard")).toBeInTheDocument();
        });

        it.each(["PRODUCT_OWNER", "ENGINEERING_MANAGER"] as const)(
            "opens the first team for %s if the selected team isn't in the new sprint",
            async (role) => {
                useSprintFourTeams([30, 10]);
                renderTeamBoards(role);
                await selectTeam("20");

                await selectSprintFour();
                expect(screen.getByLabelText("Team")).toHaveValue("30");
            }
        );

        it("keeps the team a developer selected when the page regains focus", async () => {
            const boardRequests: (string | null)[] = [];
            renderTeamBoards("DEVELOPER", 103);
            await selectTeam("20");
            server.use(
                http.get(API_ENDPOINTS.TICKETS, ({ request }) => {
                    boardRequests.push(new URL(request.url).searchParams.get("team"));
                    return undefined;
                })
            );

            window.dispatchEvent(new Event("focus"));

            await waitFor(() => expect(boardRequests).toEqual(["20"]));
            expect(await screen.findByText("Verify password reset email")).toBeInTheDocument();
            expect(screen.getByLabelText("Team")).toHaveValue("20");
        });
    });

    it("shows the selected sprint's tickets and progress", async () => {
        renderTeamBoards();

        expect(await screen.findByText("Fix token refresh error")).toBeInTheDocument();
        expect(screen.queryByText("Add service health dashboard")).not.toBeInTheDocument();

        fireEvent.change(await screen.findByLabelText("Sprint"), {
            target: { value: "4" },
        });

        await screen.findByRole("button", {
            name: "#201 Add service health dashboard, 8 points",
        });
        expect(
            within(screen.getByRole("region", { name: "Done" })).getByRole("button", {
                name: "#201 Add service health dashboard, 8 points",
            })
        ).toBeInTheDocument();
        // expect(screen.getAllByText("13 / 13 pts")).toHaveLength(2);
        expect(screen.queryByText("Fix token refresh error")).not.toBeInTheDocument();
        expect(screen.queryByText("Team members")).not.toBeInTheDocument();
    });

    it("keeps the previous sprint board until another sprint is loaded", async () => {
        let refreshStarted = false;

        server.use(
            http.get(API_ENDPOINTS.TICKETS, async ({ request }) => {
                const url = new URL(request.url);
                const teamId = Number(url.searchParams.get("team"));
                const sprintId = Number(url.searchParams.get("sprint"));
                if (sprintId === 4) {
                    refreshStarted = true;
                    await delay(200);
                }
                return HttpResponse.json(
                    ticketsFixture.filter((ticket) =>
                        ticket.sprint === sprintId && ticket.teams.includes(teamId)
                    )
                );
            })
        );
        renderTeamBoards();

        expect(await screen.findByText("Fix token refresh error")).toBeInTheDocument();
        const todoColumn = screen.getByRole("region", { name: "To Do" });
        fireEvent.change(screen.getByLabelText("Sprint"), {
            target: { value: "4" },
        });
        expect(screen.getByRole("region", { name: "To Do" })).toBe(todoColumn);
        expect(screen.getByText("Fix token refresh error")).toBeInTheDocument();
        await waitFor(() => expect(refreshStarted).toBe(true));

        expect(screen.getByText("21 / 37")).toBeInTheDocument();
        expect(screen.getByText("0 / 21")).toBeInTheDocument();
        expect(screen.getByText("Fix token refresh error")).toBeInTheDocument();

        await screen.findByRole("button", {
            name: "#201 Add service health dashboard, 8 points",
        });
        expect(screen.getAllByText("13 / 13")).toHaveLength(2);
        expect(
            within(screen.getByRole("region", { name: "Done" })).getByRole("button", {
                name: "#201 Add service health dashboard, 8 points",
            })
        ).toBeInTheDocument();
        expect(screen.queryByText("Fix token refresh error")).not.toBeInTheDocument();
    });

    it("does not keep the previous board visible if switching teams fails", async () => {
        server.use(
            http.get(API_ENDPOINTS.TICKETS, ({ request }) => {
                const url = new URL(request.url);
                const teamId = Number(url.searchParams.get("team"));
                if (teamId === 20) {
                    return HttpResponse.json(
                        { detail: "Unable to load the selected team board." },
                        { status: 500 }
                    );
                }
                return HttpResponse.json(
                    ticketsFixture.filter((ticket) =>
                        ticket.sprint === Number(url.searchParams.get("sprint")) &&
                        ticket.teams.includes(teamId)
                    )
                );
            })
        );
        renderTeamBoards("ENGINEERING_MANAGER");

        expect(await screen.findByText("Fix token refresh error")).toBeInTheDocument();
        const todoColumn = screen.getByRole("region", { name: "To Do" });
        fireEvent.change(await screen.findByLabelText("Team"), {
            target: { value: "20" },
        });

        expect(screen.getByRole("region", { name: "To Do" })).toBe(todoColumn);
        expect(await screen.findByRole("alert")).toHaveTextContent(
            "Unable to load the selected team board."
        );
        expect(screen.queryByText("Fix token refresh error")).not.toBeInTheDocument();
    });

    it("shows an empty placeholder in each column when the selected board has no tickets", async () => {
        server.use(
            http.get(API_ENDPOINTS.TICKETS, () => HttpResponse.json([]))
        );
        renderTeamBoards();

        await waitFor(() => {
            expect(screen.getAllByText("No tickets here")).toHaveLength(5);
        });
    });

    it("allows a developer without a team to view another team's board read-only", async () => {
        renderTeamBoards("DEVELOPER", 101);
        expect(await screen.findByText("Fix token refresh error")).toBeInTheDocument();
        fireEvent.change(await screen.findByLabelText("Sprint"), {
            target: { value: "4" },
        });

        expect(await screen.findByText("Add service health dashboard"))
            .toBeInTheDocument();
    });

    it.each([
        ["sprints", API_ENDPOINTS.SPRINTS, "No sprints found"],
        ["teams", API_ENDPOINTS.TEAMS, "No teams found"],
    ])("says when there are no %s", async (_, endpoint, message) => {
        server.use(http.get(endpoint, () => HttpResponse.json([])));
        renderTeamBoards("PRODUCT_OWNER");

        expect(await screen.findByText(message)).toBeVisible();
        expect(screen.queryByRole("alert")).toBeNull();
    });

    it("shows the board's sprint in View Ticket, but it can't be changed in Edit Ticket", async () => {
        renderTeamBoards();
        const boardSprint = (
            await screen.findByRole("combobox", { name: "Sprint" }) as HTMLSelectElement
        ).selectedOptions[0].title;

        fireEvent.click(await screen.findByRole("button", {
            name: "#233 Fix token refresh error, 3 points",
        }));
        const details = await screen.findByRole("dialog");
        expect(within(details).getByText("Assigned Sprint").parentElement)
            .toHaveTextContent(boardSprint);

        fireEvent.click(within(details).getByRole("button", { name: "Edit Ticket" }));
        const editor = await screen.findByRole("dialog", { name: "Edit Ticket" });
        expect(within(editor).queryByRole("combobox", { name: "Assigned Sprint" }))
            .not.toBeInTheDocument();
    });

    it("shows ticket status as read-only in the details modal", async () => {
        renderTeamBoards();

        fireEvent.click(await screen.findByRole("button", {
            name: "#233 Fix token refresh error, 3 points",
        }));

        const dialog = screen.getByRole("dialog");
        expect(dialog).toHaveClass(modalStyles.fixedLayout);
        expect(
            within(dialog).queryByRole("button", { name: "Close modal" })
        ).not.toBeInTheDocument();
        expect(
            within(dialog).getByRole("heading", {
                name: "Ticket #233",
            })
        ).toBeInTheDocument();
        expect(within(dialog).getByText("Fix token refresh error", { exact: true }))
            .toBeInTheDocument();
        expect(within(dialog).queryByLabelText("Status")).not.toBeInTheDocument();
        expect(within(dialog).getByText("Status")).toBeInTheDocument();
        expect(within(dialog).queryByLabelText("Status is read only")).not.toBeInTheDocument();
        expect(within(dialog).getByText("To Do", { exact: true })).toBeInTheDocument();
        expect(within(dialog).getByText("Found in Version")).toBeInTheDocument();
        expect(within(dialog).getByText("Priority")).toBeInTheDocument();
        expect(within(dialog).getByText("High")).toBeInTheDocument();
        expect(within(dialog).getByText("No parent")).toBeInTheDocument();
        expect(within(dialog).getByText("Emma Rivera")).toBeInTheDocument();
        expect(within(dialog).getByText("Platform")).toBeInTheDocument();
        expect(within(dialog).getByRole("button", { name: "Edit Ticket" })).toBeInTheDocument();
        expect(
            within(dialog).getByRole("button", { name: "Cancel" })
        ).toHaveClass(buttonStyles.secondary);

        fireEvent.click(dialog.parentElement!);
        fireEvent.click(screen.getByRole("button", {
            name: "#241 Implement SSO authentication flow, 8 points",
        }));
        const storyDialog = screen.getByRole("dialog");
        expect(
            within(storyDialog).getByText(
                "(#250 - Epic) Consolidate platform services"
            )
        ).toBeInTheDocument();
    });

    it.each(["PRODUCT_OWNER", "ENGINEERING_MANAGER"] as const)(
        "keeps the team board view-only for %s",
        async (role) => {
            renderTeamBoards(role);

            const ticket = await screen.findByRole("button", {
                name: "#233 Fix token refresh error, 3 points",
            });
            expect(ticket).toHaveAttribute("draggable", "false");

            fireEvent.click(ticket);
            const details = await screen.findByRole("dialog");
            expect(within(details).queryByRole("button", { name: "Edit Ticket" }))
                .not.toBeInTheDocument();

            fireEvent.click(details.parentElement!);
            const inProgress = screen.getByRole("region", { name: "In Progress" });
            fireEvent.dragStart(ticket);
            fireEvent.dragOver(inProgress);
            fireEvent.drop(inProgress);

            expect(
                within(screen.getByRole("region", { name: "To Do" })).getByRole("button", {
                    name: "#233 Fix token refresh error, 3 points",
                })
            ).toBeInTheDocument();
            expect((await getTeamBoardTickets(10, 5))
                .find((item) => item.id === 233)?.status).toBe("TODO");
        }
    );

    it("warns every user when the team has too many tickets running", async () => {
        server.use(
            http.get(`${API_ENDPOINTS.TEAMS}running/`, ({ request }) => {
                const teamId = new URL(request.url).searchParams.get("team");
                return HttpResponse.json([{
                    warning: teamId === "10"
                        ? "You have 5 people and 8 tickets running"
                        : "",
                }]);
            })
        );
        renderTeamBoards("PRODUCT_OWNER");

        expect(await screen.findByText("You have 5 people and 8 tickets running"))
            .toBeInTheDocument();

        fireEvent.change(screen.getByLabelText("Team"), { target: { value: "20" } });
        expect(await screen.findByText("Verify password reset email"))
            .toBeInTheDocument();
        expect(screen.queryByText(/tickets running/)).not.toBeInTheDocument();
    });

    it("updates the running tickets warning after a status change", async () => {
        server.use(
            http.get(`${API_ENDPOINTS.TEAMS}running/`, async () => {
                const running = (await getTeamBoardTickets(10, 5)).filter(
                    (ticket) => ["IN_PROGRESS", "IN_QA"].includes(ticket.status)
                ).length;
                return HttpResponse.json([{
                    warning: running > 2
                        ? `You have 1 person and ${running} tickets running`
                        : "",
                }]);
            })
        );
        renderTeamBoards();

        const name = "#233 Fix token refresh error, 3 points";
        fireEvent.dragStart(await screen.findByRole("button", { name }));
        expect(screen.queryByText(/tickets running/)).not.toBeInTheDocument();
        fireEvent.drop(screen.getByRole("region", { name: "In Progress" }));
        expect(await screen.findByText("You have 1 person and 3 tickets running"))
            .toBeInTheDocument();

        await waitFor(() => {
            expect(screen.getByRole("button", { name }))
                .toHaveAttribute("draggable", "true");
        });
        fireEvent.dragStart(screen.getByRole("button", { name }));
        fireEvent.drop(screen.getByRole("region", { name: "To Do" }));
        await waitFor(() => {
            expect(screen.queryByText(/tickets running/)).not.toBeInTheDocument();
        });
    });

    it("doesn't show the running tickets warning in a finished sprint", async () => {
        server.use(
            http.get(`${API_ENDPOINTS.TEAMS}running/`, () =>
                HttpResponse.json([{ warning: "You have 5 people and 8 tickets running" }])
            )
        );
        renderTeamBoards("PRODUCT_OWNER");
        expect(await screen.findByText(/tickets running/)).toBeInTheDocument();

        fireEvent.change(screen.getByLabelText("Sprint"), { target: { value: "4" } });
        expect(await screen.findByText("Add service health dashboard")).toBeInTheDocument();
        expect(screen.queryByText(/tickets running/)).not.toBeInTheDocument();
    });

    it("still shows the board when the running tickets warning fails to load", async () => {
        server.use(
            http.get(`${API_ENDPOINTS.TEAMS}running/`, () =>
                HttpResponse.json({ detail: "Server error" }, { status: 500 })
            )
        );
        renderTeamBoards();

        expect(await screen.findByText("Fix token refresh error")).toBeInTheDocument();
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    it("saves a dragged ticket's status to the API", async () => {
        renderTeamBoards();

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
        // expect(screen.getByText("0 / 21 pts")).toBeInTheDocument();
        await waitFor(async () => {
            const updatedTickets = await getTeamBoardTickets(10, 5);
            expect(updatedTickets.find((item) => item.id === 233)?.status)
                .toBe("IN_PROGRESS");
        });
    });

    it("refreshes all ticket fields from the response after a status move", async () => {
        const updatedTicket = {
            ...ticketsFixture[0],
            title: "Updated by a teammate",
            estimate_points: 8,
            assignees: [102],
            status: "IN_PROGRESS" as const,
        };
        server.use(
            http.patch(API_ENDPOINTS.TICKET_DETAIL(233), () =>
                HttpResponse.json(updatedTicket)
            )
        );
        renderTeamBoards();

        const ticket = await screen.findByRole("button", {
            name: "#233 Fix token refresh error, 3 points",
        });
        const inProgress = screen.getByRole("region", { name: "In Progress" });
        fireEvent.dragStart(ticket);
        fireEvent.dragOver(inProgress);
        fireEvent.drop(inProgress);

        const updatedCard = await within(inProgress).findByRole("button", {
            name: "#233 Updated by a teammate, 8 points",
        });
        expect(within(updatedCard).getByLabelText("Assigned to Sofia Park"))
            .toBeInTheDocument();
    });

    it.each(["succeeds", "fails"] as const)(
        "ignores a delayed move response after switching sprints when it %s",
        async (outcome) => {
            let finishPatch!: () => void;
            let startPatch!: () => void;
            let releasePatch!: () => void;
            const patchFinished = new Promise<void>((resolve) => {
                finishPatch = resolve;
            });
            const patchStarted = new Promise<void>((resolve) => {
                startPatch = resolve;
            });
            const patchGate = new Promise<void>((resolve) => {
                releasePatch = resolve;
            });
            server.use(
                http.get(API_ENDPOINTS.TICKETS, ({ request }) => {
                    const sprintId = Number(
                        new URL(request.url).searchParams.get("sprint")
                    );
                    return HttpResponse.json([
                        {
                            ...ticketsFixture[0],
                            status: sprintId === 5 ? "IN_PROGRESS" : "TODO",
                            sprint: sprintId,
                            teams: [10],
                        },
                    ]);
                }),
                http.patch(`${API_ENDPOINTS.TICKETS}:ticketId/`, async () => {
                    startPatch();
                    await patchGate;
                    finishPatch();
                    return outcome === "succeeds"
                        ? HttpResponse.json({
                            ...ticketsFixture[0],
                            status: "DONE",
                        })
                        : HttpResponse.json(
                            { detail: "Unable to update ticket status." },
                            { status: 500 }
                        );
                })
            );
            renderTeamBoards();

            const ticket = await screen.findByRole("button", {
                name: "#233 Fix token refresh error, 3 points",
            });
            fireEvent.dragStart(ticket);
            const done = screen.getByRole("region", { name: "Done" });
            fireEvent.dragOver(done);
            fireEvent.drop(done);
            await patchStarted;

            fireEvent.change(await screen.findByLabelText("Sprint"), {
                target: { value: "4" },
            });
            const todoRegion = await screen.findByRole("region", { name: "To Do" });
            expect(
                await within(todoRegion).findByRole("button", {
                    name: "#233 Fix token refresh error, 3 points",
                })
            ).toBeInTheDocument();
            releasePatch();
            await patchFinished;

            await waitFor(() => {
                expect(screen.queryByRole("alert")).not.toBeInTheDocument();
                expect(
                    within(screen.getByRole("region", { name: "To Do" })).getByRole(
                        "button",
                        { name: "#233 Fix token refresh error, 3 points" }
                    )
                ).toBeInTheDocument();
            });
        }
    );

    it("restores the previous ticket status and reports an error when saving fails", async () => {
        server.use(
            http.patch(`${API_ENDPOINTS.TICKETS}:ticketId/`, () =>
                HttpResponse.json(
                    { detail: "Unable to update ticket status." },
                    { status: 500 }
                )
            )
        );
        renderTeamBoards();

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
            await within(screen.getByRole("region", { name: "To Do" })).findByRole(
                "button",
                { name: "#233 Fix token refresh error, 3 points" }
            )
        ).toBeInTheDocument();
    });

    it("opens the edit form and persists ticket changes", async () => {
        renderTeamBoards();

        const dialog = await openTicketEditor();
        expect(dialog).toHaveClass(modalStyles.fixedLayout);
        expect(
            within(dialog).queryByRole("button", { name: "Close modal" })
        ).not.toBeInTheDocument();
        expect(
            within(dialog).getByRole("button", { name: "Cancel" })
        ).toHaveClass(buttonStyles.secondary);
        expect(within(dialog).queryByRole("button", { name: "Delete Ticket" }))
            .not.toBeInTheDocument();
        expect(within(dialog).getByLabelText("Estimate Points"))
            .toBeInTheDocument();
        expect(within(dialog).getByLabelText("Parent"))
            .toHaveValue("");
        const teamsField = within(dialog).getByText("Assigned Teams")
            .parentElement;
        const assigneesField = within(dialog).getByText("Assignees", { exact: true })
            .parentElement;
        expect(teamsField?.nextElementSibling).toBe(assigneesField);
        const priority = within(dialog).getByLabelText("Priority");
        expect(priority).toHaveValue("HIGH");
        expect(within(dialog).getByLabelText("Found in Version")).toBeInTheDocument();
        const status = within(dialog).getByLabelText("Status");
        expect(status.tagName).toBe("SELECT");
        expect(status).toHaveValue("TODO");
        expect(status).toHaveDisplayValue("To Do");
        expect(
            within(status)
                .getAllByRole("option")
                .map((option) => option.getAttribute("value"))
        ).toEqual([
            "TODO",
            "IN_PROGRESS",
            "WAITING_FOR_QA",
            "IN_QA",
            "DONE",
        ]);
        expect(
            within(status).getByRole("option", { name: "In Progress" })
        ).toHaveValue("IN_PROGRESS");
        expect(
            status.parentElement?.nextElementSibling
        ).toBe(within(dialog).getByLabelText("Estimate Points").parentElement);
        fireEvent.change(priority, { target: { value: "LOW" } });
        fireEvent.change(status, { target: { value: "IN_PROGRESS" } });
        fireEvent.change(within(dialog).getByLabelText("Title *"), {
            target: { value: "Fix token refresh handling" },
        });
        fireEvent.change(within(dialog).getByLabelText("Add team"), {
            target: { value: "20" },
        });
        fireEvent.change(within(dialog).getByLabelText("Add assignee"), {
            target: { value: "106" },
        });
        fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));

        const updatedCard = await screen.findByRole("button", {
            name: "#233 Fix token refresh handling, 3 points",
        });
        const inProgress = screen.getByRole("region", { name: "In Progress" });
        expect(within(inProgress).getByRole("button", {
            name: "#233 Fix token refresh handling, 3 points",
        })).toBeInTheDocument();
        expect(within(updatedCard).getByText("Low")).toBeInTheDocument();
        await waitFor(() => {
            expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        });
        const savedTicket = (await getTeamBoardTickets(10, 5))
            .find((ticket) => ticket.id === 233);
        expect(savedTicket).toMatchObject({
            title: "Fix token refresh handling",
            priority_level: "LOW",
            status: "IN_PROGRESS",
            estimate_points: 3,
            teams: [10, 20],
            assignees: [101, 106],
        });

        fireEvent.click(updatedCard);
        const details = await screen.findByRole("dialog");
        expect(within(details).getByText("Low")).toBeInTheDocument();
        expect(within(details).getByText("In Progress", { exact: true }))
            .toBeInTheDocument();
    });

    it("shows a parent that isn't on the board and keeps it selectable, without loading it", async () => {
        const parent201 = {
            parent: 201,
            parent_title: "Add service health dashboard",
            parent_type: "STORY",
        };
        const fetchSpy = vi.spyOn(globalThis, "fetch");
        server.use(
            http.get(API_ENDPOINTS.TICKETS, ({ request }) => {
                const url = new URL(request.url);
                const teamId = Number(url.searchParams.get("team"));
                const sprintId = Number(url.searchParams.get("sprint"));
                return HttpResponse.json(
                    ticketsFixture
                        .filter(
                            (ticket) =>
                                ticket.sprint === sprintId &&
                                ticket.teams.includes(teamId)
                        )
                        .map((ticket) =>
                            ticket.id === 233
                                ? { ...ticket, ...parent201 }
                                : ticket
                        )
                );
            }),
            http.get(API_ENDPOINTS.TICKET_DETAIL(233), () =>
                HttpResponse.json({ ...ticketsFixture[0], ...parent201 })
            )
        );
        renderTeamBoards();

        fireEvent.click(await screen.findByRole("button", {
            name: "#233 Fix token refresh error, 3 points",
        }));
        const details = await screen.findByRole("dialog");
        expect(
            await within(details).findByText(
                "(#201 - Story) Add service health dashboard"
            )
        ).toBeInTheDocument();
        fireEvent.click(within(details).getByRole("button", { name: "Edit Ticket" }));

        await waitFor(() => {
            expect(screen.getByLabelText("Title *"))
                .toHaveValue("Fix token refresh error");
            expect(screen.getByLabelText("Parent")).toHaveValue("201");
        });
        const editor = screen.getByRole("dialog");
        const parent = within(editor).getByLabelText("Parent");
        expect(parent).toHaveValue("201");
        expect(
            within(parent).getByRole("option", {
                name: /#201.*Add service health dashboard/,
            })
        ).toBeInTheDocument();

        fireEvent.change(parent, { target: { value: "250" } });
        expect(parent).toHaveValue("250");
        expect(
            within(parent).getByRole("option", {
                name: /#201.*Add service health dashboard/,
            })
        ).toBeInTheDocument();

        fireEvent.change(parent, { target: { value: "201" } });
        expect(parent).toHaveValue("201");
        expect(fetchSpy.mock.calls.map(([url]) => url))
            .not.toContain(API_ENDPOINTS.TICKET_DETAIL(201));
        fetchSpy.mockRestore();
    });

    it("discards unsaved edits when reopening the same ticket", async () => {
        renderTeamBoards();

        const dialog = await openTicketEditor();
        fireEvent.change(within(dialog).getByLabelText("Title *"), {
            target: { value: "Unsaved title" },
        });
        fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));

        const details = await screen.findByRole("dialog");
        fireEvent.click(within(details).getByRole("button", { name: "Edit Ticket" }));

        await waitFor(() => {
            expect(screen.getByLabelText("Title *"))
                .toHaveValue("Fix token refresh error");
        });
        const reopenedDialog = screen.getByRole("dialog");
        expect(within(reopenedDialog).getByLabelText("Title *"))
            .toHaveValue("Fix token refresh error");
    });

    it("preserves ticket edits when the board updates in the background", async () => {
        renderTeamBoards();

        const dialog = await openTicketEditor();
        const titleInput = within(dialog).getByLabelText("Title *");
        fireEvent.change(titleInput, {
            target: { value: "Draft while the board updates" },
        });

        const ticketCard = screen.getByRole("button", {
            name: "#233 Fix token refresh error, 3 points",
        });
        const inProgress = screen.getByRole("region", { name: "In Progress" });
        fireEvent.dragStart(ticketCard);
        fireEvent.dragOver(inProgress);
        fireEvent.drop(inProgress);

        await waitFor(async () => {
            expect((await getTeamBoardTickets(10, 5))
                .find((ticket) => ticket.id === 233)?.status).toBe("IN_PROGRESS");
        });
        expect(titleInput).toHaveValue("Draft while the board updates");
    });

    it("allows an empty estimate and saves it as null", async () => {
        renderTeamBoards();

        const dialog = await openTicketEditor();
        fireEvent.change(within(dialog).getByLabelText("Estimate Points"), {
            target: { value: "" },
        });
        fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));

        await waitFor(async () => {
            expect(
                (await getTeamBoardTickets(10, 5))
                    .find((ticket) => ticket.id === 233)?.estimate_points
            ).toBeNull();
        });
    });

    it("does not allow an estimate of 0", async () => {
        renderTeamBoards();

        const dialog = await openTicketEditor();
        const estimate = within(dialog).getByLabelText("Estimate Points");
        fireEvent.change(estimate, { target: { value: "0" } });

        // The browser doesn't submit an invalid field, and neither does the form.
        expect(estimate).toBeInvalid();
        fireEvent.submit(estimate.closest("form")!);
        expect(within(dialog).getByText("Estimate must be a positive whole number."))
            .toBeInTheDocument();
        expect((await getTeamBoardTickets(10, 5))
            .find((ticket) => ticket.id === 233)?.estimate_points).toBe(3);
    });

    it("requires a priority before saving a ticket", async () => {
        const patchTicket = vi.fn();
        server.use(
            http.patch(API_ENDPOINTS.TICKET_DETAIL(229), async ({ request }) => {
                patchTicket(await request.json());
                return HttpResponse.json(ticketsFixture[1]);
            })
        );
        renderTeamBoards();

        const dialog = await openTicketEditor({
            id: 229,
            title: "Add audit trail to admin actions",
            points: 3,
        });
        fireEvent.change(within(dialog).getByLabelText("Priority"), {
            target: { value: "" },
        });
        fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));

        expect(within(dialog).getByRole("alert")).toHaveTextContent(
            "Priority is required."
        );
        expect(patchTicket).not.toHaveBeenCalled();
    });

    it("keeps a valid existing assignee selected", async () => {
        renderTeamBoards();

        const dialog = await openTicketEditor();

        expect(within(dialog).getByText("Emma Rivera")).toBeInTheDocument();
        expect(within(dialog).queryByRole("alert")).not.toBeInTheDocument();
        expect(within(dialog).getByRole("button", { name: "Save" })).toBeEnabled();
    });

    const capturePatch = () => {
        const patches: { teams: number[]; assignees: number[] }[] = [];
        server.use(
            http.patch(API_ENDPOINTS.TICKET_DETAIL(233), async ({ request }) => {
                const payload = await request.json() as (typeof patches)[number];
                patches.push(payload);
                return HttpResponse.json({ ...ticketsFixture[0], ...payload });
            })
        );
        return patches;
    };

    it("warns that changing teams removes an assignee, and removes them on save", async () => {
        const patches = capturePatch();
        renderTeamBoards();

        const dialog = await openTicketEditor();
        expect(within(dialog).queryByText(/will be removed/)).not.toBeInTheDocument();
        fireEvent.click(within(dialog).getByRole("button", { name: "Remove Platform" }));
        expect(await within(dialog).findByText(/will be removed/))
            .toHaveTextContent("Emma Rivera will be removed from the ticket when you save");

        fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
        await waitFor(() => expect(patches).toHaveLength(1));
        expect(patches[0]).toMatchObject({ teams: [], assignees: [] });
    });

    it("keeps an assignee who left the team when the teams don't change", async () => {
        const patches = capturePatch();
        server.use(http.get("/api/memberships/", () =>
            HttpResponse.json(membershipsFixture.filter(({ user }) => user !== 101))
        ));
        renderTeamBoards();

        const dialog = await openTicketEditor();
        expect(within(dialog).getByText("Emma Rivera")).toBeInTheDocument();
        expect(within(dialog).queryByText(/will be removed/)).not.toBeInTheDocument();
        fireEvent.change(within(dialog).getByLabelText("Title *"), { target: { value: "New title" } });
        fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));

        await waitFor(() => expect(patches).toHaveLength(1));
        expect(patches[0].assignees).toContain(101);
    });

    it("saves when only the assignees changed, and sends nothing when nothing changed", async () => {
        const patches = capturePatch();
        renderTeamBoards();

        let dialog = await openTicketEditor();
        fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
        expect(dialog).not.toBeInTheDocument();
        expect(patches).toHaveLength(0);

        dialog = await openTicketEditor();
        fireEvent.click(within(dialog).getByRole("button", { name: "Remove Emma Rivera" }));
        fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
        await waitFor(() => expect(patches).toHaveLength(1));
        expect(patches[0].assignees).not.toContain(101);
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
        renderTeamBoards();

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
        renderTeamBoards();

        const dialog = await openTicketEditor();
        expect(
            within(within(dialog).getByLabelText("Add assignee"))
                .getByRole("option", { name: "Sofia Park" })
        ).toBeInTheDocument();
        expect(absenceRequest).not.toHaveBeenCalled();
    });

    describe("finished sprints (S5-01)", () => {
        // Sprint 4 has ended: one ticket was done, two moved on unfinished.
        function useFinishedSprintTickets() {
            const base = ticketsFixture[0];
            server.use(
                http.get(API_ENDPOINTS.TICKETS, ({ request }) => {
                    const sprint = new URL(request.url).searchParams.get("sprint");
                    if (sprint !== "4") return undefined;
                    return HttpResponse.json([
                        { ...base, id: 301, title: "Finished in time", status: "DONE", sprint: 4 },
                        {
                            ...base, id: 302, title: "Moved on to sprint 5", status: "IN_PROGRESS",
                            sprint: 4, from_history: true, moved_to_sprint: 5,
                        },
                        {
                            ...base, id: 303, title: "Back to the backlog", status: "TODO",
                            sprint: 4, from_history: true, moved_to_sprint: null,
                        },
                    ]);
                })
            );
        }

        async function openSprintFour() {
            await screen.findByText("Fix token refresh error");
            fireEvent.change(screen.getByLabelText("Sprint"), { target: { value: "4" } });
            return screen.findByRole("region", { name: "Sprint report" });
        }

        it("shows a sprint report and where the unfinished tickets went", async () => {
            useFinishedSprintTickets();
            renderTeamBoards();
            const report = await openSprintFour();

            expect(report).toHaveTextContent("Completed1 of 3 tickets");
            expect(report).toHaveTextContent("Not completed2 tickets");
            expect(report).toHaveTextContent("1 to Sprint 5 · 1 to backlog");
            expect(report).toHaveTextContent("Read only");
        });

        it("keeps moved tickets in their old column with where they went", async () => {
            useFinishedSprintTickets();
            renderTeamBoards();
            await openSprintFour();

            const moved = within(screen.getByRole("region", { name: "In Progress" }))
                .getByRole("button", { name: /#302 Moved on to sprint 5/ });
            expect(moved).toHaveTextContent("Moved to Sprint 5");
            expect(moved).toHaveAccessibleName(
                "#302 Moved on to sprint 5, 3 points, moved to sprint 5"
            );
            expect(within(screen.getByRole("region", { name: "To Do" }))
                .getByRole("button", { name: /#303 Back to the backlog/ }))
                .toHaveTextContent("Moved to backlog");
        });

        it("does not let anything change in a finished sprint", async () => {
            useFinishedSprintTickets();
            // the user is in the team in sprint 4, so only the end of the sprint blocks it
            renderTeamBoards();
            await openSprintFour();

            for (const name of [/#301 Finished in time/, /#302 Moved on/, /#303 Back to/]) {
                expect(screen.getByRole("button", { name })).toHaveAttribute("draggable", "false");
            }
            fireEvent.click(screen.getByRole("button", { name: /#302 Moved on/ }));
            const dialog = await screen.findByRole("dialog");
            expect(within(dialog).queryByRole("button", { name: "Edit Ticket" }))
                .not.toBeInTheDocument();
        });

        it("shows a moved ticket as it was, not as it is now", async () => {
            useFinishedSprintTickets();
            const detailRequested = vi.fn();
            server.use(
                // now the ticket is in sprint 5 and already done
                http.get(API_ENDPOINTS.TICKET_DETAIL(302), () => {
                    detailRequested();
                    return HttpResponse.json({
                        ...ticketsFixture[0], id: 302, title: "Moved on to sprint 5",
                        status: "DONE", sprint: 5,
                    });
                })
            );
            renderTeamBoards();
            await openSprintFour();

            fireEvent.click(screen.getByRole("button", { name: /#302 Moved on/ }));
            expect(await screen.findByRole("dialog")).toBeInTheDocument();
            await new Promise((resolve) => setTimeout(resolve, 50));

            expect(detailRequested).not.toHaveBeenCalled();
            expect(screen.getByRole("dialog")).toBeInTheDocument();
            expect(within(screen.getByRole("region", { name: "In Progress" }))
                .getByRole("button", { name: /#302 Moved on/ })).toBeInTheDocument();
        });

        // Sprint 4 has ended with these tickets instead.
        function useSprintFourTickets(tickets: object[]) {
            server.use(
                http.get(API_ENDPOINTS.TICKETS, ({ request }) => {
                    const sprint = new URL(request.url).searchParams.get("sprint");
                    if (sprint !== "4") return undefined;
                    return HttpResponse.json(tickets);
                })
            );
        }

        it("reports a finished sprint where every ticket was done", async () => {
            const base = ticketsFixture[0];
            useSprintFourTickets([
                { ...base, id: 301, title: "First done", status: "DONE", sprint: 4 },
                { ...base, id: 302, title: "Second done", status: "DONE", sprint: 4 },
            ]);
            renderTeamBoards();
            const report = await openSprintFour();

            expect(report).toHaveTextContent("Completed2 of 2 tickets");
            expect(report).toHaveTextContent("Not completed0 tickets");
            expect(report).not.toHaveTextContent(/ to /);
            expect(within(screen.getByRole("region", { name: "Done" }))
                .getAllByRole("button", { name: /#30[12]/ })).toHaveLength(2);
            expect(screen.queryByText(/Moved to/)).not.toBeInTheDocument();
        });

        it("reports a finished sprint without any tickets", async () => {
            useSprintFourTickets([]);
            renderTeamBoards();
            const report = await openSprintFour();

            expect(report).toHaveTextContent("Completed0 of 0 tickets");
            expect(report).toHaveTextContent("Not completed0 tickets");
            expect(report).toHaveTextContent("Read only");
            expect(screen.getAllByText("No tickets here")).toHaveLength(boardColumns.length);
        });

        it("still shows a moved ticket when its new sprint isn't in the list", async () => {
            const base = ticketsFixture[0];
            useSprintFourTickets([
                {
                    ...base, id: 302, title: "Moved far away", status: "IN_PROGRESS",
                    sprint: 4, from_history: true, moved_to_sprint: 99,
                },
            ]);
            renderTeamBoards();
            const report = await openSprintFour();

            expect(report).toHaveTextContent("1 to the next sprint");
            expect(within(screen.getByRole("region", { name: "In Progress" }))
                .getByRole("button", { name: /#302 Moved far away/ }))
                .toHaveTextContent("Moved to the next sprint");
        });

        it("has no sprint report for a sprint that is still running", async () => {
            renderTeamBoards();
            await screen.findByText("Fix token refresh error");
            expect(screen.queryByRole("region", { name: "Sprint report" })).not.toBeInTheDocument();
        });
    });

    it("marks tickets that were carried over from earlier sprints", async () => {
        server.use(
            http.get(API_ENDPOINTS.TICKETS, () =>
                HttpResponse.json([
                    { ...ticketsFixture[0], carried_over_count: 1 },
                    { ...ticketsFixture[1], carried_over_count: 2 },
                    { ...ticketsFixture[2], carried_over_count: 0 },
                ])
            )
        );
        renderTeamBoards();

        expect(await screen.findByRole("button", { name: /#233 Fix token refresh error/ }))
            .toHaveTextContent("Carried over");
        expect(screen.getByRole("button", { name: /#229 Add audit trail/ }))
            .toHaveTextContent("Carried over ×2");
        expect(screen.getByRole("button", { name: /#241 Implement SSO/ }))
            .not.toHaveTextContent("Carried over");
        expect(screen.getByTitle("Not finished in 2 earlier sprints")).toBeInTheDocument();
    });

    it("displays an API error when tickets cannot be loaded", async () => {
        server.use(
            http.get(API_ENDPOINTS.TICKETS, () =>
                HttpResponse.json({ detail: "Unable to load tickets." }, { status: 500 })
            )
        );

        renderTeamBoards();

        expect(await screen.findByRole("alert")).toHaveTextContent(
            "Unable to load tickets."
        );
    });
});
