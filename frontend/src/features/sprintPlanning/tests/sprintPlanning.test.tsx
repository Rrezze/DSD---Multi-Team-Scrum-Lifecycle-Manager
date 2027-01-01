import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactElement } from "react";
import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { delay, http, HttpResponse } from "msw";

import API_ENDPOINTS from "../../../constants/apiEndPoints";
import spinnerStyles from "../../../components/loadingSpinner/loadingSpinner.module.css";
import { server } from "../../../tests/mocks/server";
import { AuthProvider } from "../../authentication/authContext";
import { saveSessionUser } from "../../authentication/authenticationSession";
import type {
    BacklogTicket,
    PriorityLevel,
} from "../../productBacklog/productBacklogTypes";
import {
    backlogTickets,
    capacityFixtures,
    sprintFiveFixture,
    sprintFixtures,
    teamFixtures,
} from "./sprintPlanning.fixtures";
import { createSprintPlanningHandlers } from "./sprintPlanning.handlers";
import SprintPlanning from "../sprintPlanning";
import filterStyles from "../components/sprintPlanningFilters/sprintPlanningFilters.module.css";
import { addCalendarDays, formatSprintDate, getTodayDateInputValue } from "../sprintPlanningUtils";

const renderSprintPlanning = (element: ReactElement) =>
    render(element, { wrapper: AuthProvider });

const openOverview = async () => {
    if (!screen.queryByRole("heading", { name: "Sprint Planning Overview" })) {
        fireEvent.click(await screen.findByRole("button", { name: /Back to Planning Overview/ }));
    }
    await screen.findByRole("region", { name: "Sprint 5" });
};

const openSprintDetails = async (sprintName = "Sprint 5") => {
    const sprintColumn = await screen.findByRole("region", { name: sprintName });
    fireEvent.click(within(sprintColumn).getByRole("button", { name: new RegExp(sprintName) }));
    return screen.findByRole("region", { name: "Sprint Backlog" });
};

const openFilterDropdown = (dialog: HTMLElement, label: string) => {
    fireEvent.click(within(dialog).getByRole("button", {
        name: new RegExp(`^${label}`),
    }));
};

const setPoints = (dialog: HTMLElement, min: string, max: string) => {
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Min" }), { target: { value: min } });
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Max" }), { target: { value: max } });
};

function createDataTransfer() {
    const storedData = new Map<string, string>();
    return {
        setData: (type: string, value: string) => storedData.set(type, value),
        getData: (type: string) => storedData.get(type) ?? "",
        effectAllowed: "move",
    };
}

const allRoles = ["PRODUCT_OWNER", "ENGINEERING_MANAGER", "DEVELOPER"] as const;

const signInAs = (role: (typeof allRoles)[number]) => saveSessionUser({
    id: 2,
    username: "user",
    first_name: "Some",
    last_name: "User",
    role,
});

describe("Sprint Planning", () => {
    beforeEach(() => {
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(new Date("2026-12-07T10:00:00Z"));

        server.resetHandlers();
        server.use(...createSprintPlanningHandlers());
        sessionStorage.removeItem("scrumflow.user");
        sessionStorage.removeItem("scrumflow.sprintPlanning.selectedSprintId");
        sessionStorage.removeItem("scrumflow.sprintPlanning.selectedSprintRole");
        sessionStorage.removeItem("scrumflow.sprintPlanning.viewMode");
        sessionStorage.removeItem("scrumflow.sprintPlanning.viewModeRole");
        saveSessionUser({
            id: 1,
            username: "owner",
            first_name: "Product",
            last_name: "Owner",
            role: "PRODUCT_OWNER",
        });
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it("shows the loading spinner while the sprints load", async () => {
        // Slow response, then the usual handler answers.
        server.use(http.get(API_ENDPOINTS.SPRINTS, async () => { await delay(600); }));
        renderSprintPlanning(<SprintPlanning />);

        expect(await screen.findByText("Loading sprint planning...")).toBeInTheDocument();
        await waitFor(() =>
            expect(screen.queryByText("Loading sprint planning...")).not.toBeInTheDocument()
        );
        expect(screen.getByRole("region", { name: "Sprint 5" })).toBeInTheDocument();
    });

    it("doesn't say the backlog is empty while its tickets load", async () => {
        // Slow response, then the usual handler answers.
        server.use(http.get(API_ENDPOINTS.TICKETS, async () => { await delay(600); }));
        renderSprintPlanning(<SprintPlanning />);

        expect(await screen.findByText("Loading sprint planning...")).toBeInTheDocument();
        expect(screen.queryByText("No tickets left in the backlog.")).not.toBeInTheDocument();
        expect(screen.queryByText("No tickets here")).not.toBeInTheDocument();
        await waitFor(() =>
            expect(screen.queryByText("Loading sprint planning...")).not.toBeInTheDocument()
        );
    });

    it("doesn't show full capacity bars while an opened sprint loads", async () => {
        server.use(
            ...createSprintPlanningHandlers({
                sprints: [sprintFiveFixture],
                teams: teamFixtures,
                capacities: capacityFixtures,
                tickets: [{ ...backlogTickets[0], sprint: sprintFiveFixture.id, teams: [1] }],
            })
        );
        renderSprintPlanning(<SprintPlanning />);
        await screen.findByText("Implement login");

        // Slow response, then the usual handler answers.
        server.use(http.get(`${API_ENDPOINTS.TEAMS}capacity/`, async () => { await delay(600); }));
        fireEvent.click(screen.getByRole("button", { name: /Sprint 5/ }));

        expect(await screen.findByText("Loading sprint planning...")).toBeInTheDocument();
        expect(screen.queryByText("Assigned Load")).not.toBeInTheDocument();
        expect(await screen.findAllByText("Assigned Load")).not.toHaveLength(0);
    });

    it("opens the overview after returning and remounting from Back to Planning Overview", async () => {
        const firstRender = renderSprintPlanning(<SprintPlanning />);

        expect(await screen.findByRole("heading", { name: "Sprint Planning Overview" }))
            .toBeInTheDocument();
        await openSprintDetails();
        fireEvent.click(await screen.findByRole("button", { name: /Back to Planning Overview/ }));
        expect(await screen.findByRole("heading", { name: "Sprint Planning Overview" }))
            .toBeInTheDocument();
        expect(sessionStorage.getItem("scrumflow.sprintPlanning.selectedSprintId")).toBeNull();
        expect(sessionStorage.getItem("scrumflow.sprintPlanning.viewMode")).toBe("overview");

        firstRender.unmount();
        renderSprintPlanning(<SprintPlanning />);

        expect(await screen.findByRole("heading", { name: "Sprint Planning Overview" }))
            .toBeInTheDocument();
        expect(screen.queryByRole("region", { name: "Sprint Backlog" })).not.toBeInTheDocument();
    });

    it("opens the active sprint details by default for developers and engineering managers", async () => {
        const roleUsers = [
            {
                id: 2,
                username: "developer",
                first_name: "Dev",
                last_name: "User",
                role: "DEVELOPER" as const,
            },
            {
                id: 3,
                username: "manager",
                first_name: "Engineering",
                last_name: "Manager",
                role: "ENGINEERING_MANAGER" as const,
            },
        ];

        for (const roleUser of roleUsers) {
            saveSessionUser(roleUser);
            const rendered = renderSprintPlanning(<SprintPlanning />);

            expect(await screen.findByRole("heading", { name: "Sprint 5" })).toBeInTheDocument();
            expect(await screen.findByRole("region", { name: "Sprint Backlog" })).toBeInTheDocument();
            expect(screen.queryByRole("heading", { name: "Sprint Planning Overview" }))
                .not.toBeInTheDocument();
            if (roleUser.role === "DEVELOPER") {
                expect(screen.queryByRole("region", { name: "Teams" })).not.toBeInTheDocument();
            } else {
                expect(screen.getByRole("region", { name: "Teams" })).toBeInTheDocument();
            }

            rendered.unmount();
        }
    });

    it("does not allow developers to create sprints", async () => {
        saveSessionUser({
            id: 2,
            username: "developer",
            first_name: "Dev",
            last_name: "User",
            role: "DEVELOPER",
        });
        renderSprintPlanning(<SprintPlanning />);

        await openOverview();
        expect(await screen.findByRole("region", { name: "Sprint 5" })).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "+ Create Sprint" }))
            .not.toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "+ New Sprint" }))
            .not.toBeInTheDocument();
    });

    it("shows the full overview to developers while restricting sprint details to their team", async () => {
        const sprintTickets = [
            { ...backlogTickets[0], id: 11, title: "Own sprint ticket", sprint: 5, teams: [1] },
            { ...backlogTickets[0], id: 12, title: "Shared sprint ticket", sprint: 5, teams: [1, 2] },
            { ...backlogTickets[0], id: 13, title: "Other sprint ticket", sprint: 5, teams: [2] },
            { ...backlogTickets[0], id: 14, title: "Unassigned sprint ticket", sprint: 5, teams: [] },
            { ...backlogTickets[0], id: 15, title: "Future team sprint ticket", sprint: 6, teams: [2] },
            { ...backlogTickets[0], id: 16, title: "Other future sprint ticket", sprint: 6, teams: [1] },
            { ...backlogTickets[0], id: 17, title: "Shared future sprint ticket", sprint: 6, teams: [1, 2] },
        ];
        const backlogItems = [
            { ...backlogTickets[0], id: 21, title: "Own backlog ticket", teams: [1] },
            { ...backlogTickets[0], id: 22, title: "Shared backlog ticket", teams: [1, 2] },
            { ...backlogTickets[0], id: 23, title: "Future team backlog ticket", teams: [2] },
            { ...backlogTickets[0], id: 24, title: "Unassigned backlog ticket", teams: [] },
        ];
        server.use(...createSprintPlanningHandlers({
            sprints: [
                sprintFiveFixture,
                {
                    id: 6,
                    name: "Sprint 6",
                    start_date: "2026-12-14",
                    end_date: "2026-12-27",
                    goal: "",
                    status: "Planning",
                },
            ],
            teams: teamFixtures,
            tickets: [...sprintTickets, ...backlogItems],
            userTeamsBySprint: {
                [sprintFiveFixture.id]: teamFixtures[0].id,
                6: teamFixtures[1].id,
            },
        }));
        saveSessionUser({
            id: 2,
            username: "developer",
            first_name: "Dev",
            last_name: "User",
            role: "DEVELOPER",
        });
        renderSprintPlanning(<SprintPlanning />);

        await openOverview();

        expect(await screen.findByText("Own backlog ticket")).toBeInTheDocument();
        expect(screen.getByText("Shared backlog ticket")).toBeInTheDocument();
        expect(screen.getByText("Future team backlog ticket")).toBeInTheDocument();
        expect(screen.queryByText("Unassigned backlog ticket")).toBeInTheDocument();
        expect(screen.getByText("Own sprint ticket")).toBeInTheDocument();
        expect(screen.getByText("Shared sprint ticket")).toBeInTheDocument();
        expect(screen.queryByText("Other sprint ticket")).toBeInTheDocument();
        expect(screen.queryByText("Unassigned sprint ticket")).toBeInTheDocument();
        expect(await screen.findByText("Future team sprint ticket")).toBeInTheDocument();
        expect(screen.queryByText("Other future sprint ticket")).toBeInTheDocument();
        expect(screen.getByText("Shared future sprint ticket")).toBeInTheDocument();

        const sprintColumn = screen.getByRole("region", { name: "Sprint 5" });
        fireEvent.click(within(sprintColumn).getByRole("button", { name: /Sprint 5/ }));
        const sprintBacklog = await screen.findByRole("region", { name: "Sprint Backlog" });
        expect(within(sprintBacklog).getByText("Own sprint ticket")).toBeInTheDocument();
        expect(within(sprintBacklog).getByText("Shared sprint ticket")).toBeInTheDocument();
        expect(within(sprintBacklog).queryByText("Other sprint ticket")).not.toBeInTheDocument();
    });

    it.each(allRoles)(
        "lets %s move any ticket between the backlog and the sprints (S5-U10)",
        async (role) => {
            // The user is in Platform, but the ticket is Integration's.
            const patches: unknown[] = [];
            server.use(...createSprintPlanningHandlers({
                teams: teamFixtures,
                tickets: [{ ...backlogTickets[0], title: "Integration ticket", teams: [2] }],
                userTeamsBySprint: { 5: 1, 6: 1 },
                onTicketPatch: (_ticketId, payload) => patches.push(payload),
            }));
            signInAs(role);
            renderSprintPlanning(<SprintPlanning />);
            await openOverview();

            const dragTicket = async (from: string, to: string) => {
                const title = await within(screen.getByRole("region", { name: from }))
                    .findByText("Integration ticket");
                const card = title.closest("article")!;
                expect(card).toHaveAttribute("draggable", "true");
                const dataTransfer = createDataTransfer();
                const destination = screen.getByRole("region", { name: to });
                fireEvent.dragStart(card, { dataTransfer });
                // The browser only allows a drop where dragover is accepted.
                expect(fireEvent.dragOver(destination, { dataTransfer })).toBe(false);
                fireEvent.drop(destination, { dataTransfer });
                await within(destination).findByText("Integration ticket");
            };

            await dragTicket("Product Backlog", "Sprint 5");
            expect(await screen.findByRole("status")).toHaveTextContent("Ticket added to sprint.");
            await dragTicket("Sprint 5", "Sprint 6");
            expect(await screen.findByRole("status")).toHaveTextContent("Ticket moved to another sprint.");
            await dragTicket("Sprint 6", "Product Backlog");
            expect(await screen.findByRole("status")).toHaveTextContent("Ticket returned to backlog.");
            // Only the sprint changes, the ticket stays with its team.
            expect(patches).toEqual([{ sprint: 5 }, { sprint: 6 }, { sprint: null }]);
        }
    );

    it("only shows the Open/Close Planning control to product owners", async () => {
        saveSessionUser({
            id: 2,
            username: "developer",
            first_name: "Dev",
            last_name: "User",
            role: "DEVELOPER",
        });
        renderSprintPlanning(<SprintPlanning />);
        await openOverview();

        const sprintColumn = screen.getByRole("region", { name: "Sprint 5" });
        fireEvent.click(within(sprintColumn).getByRole("button", { name: /Sprint 5/ }));
        await screen.findByRole("region", { name: "Sprint Backlog" });

        expect(screen.queryByRole("button", { name: "Open Planning" })).not.toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Close Planning" })).not.toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Sprint options" })).not.toBeInTheDocument();
    });

    it("does not allow engineering managers to create, edit, or delete sprints", async () => {
        signInAs("ENGINEERING_MANAGER");
        renderSprintPlanning(<SprintPlanning />);

        await openOverview();
        expect(screen.queryByRole("button", { name: "+ New Sprint" }))
            .not.toBeInTheDocument();

        // Sprint 6 hasn't started, so a product owner could edit and delete it here.
        await openSprintDetails("Sprint 6");
        expect(screen.getByRole("heading", { name: "Sprint 6" })).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Sprint options" }))
            .not.toBeInTheDocument();
    });

    it("displays all priority values on backlog, sprint, and sprint backlog tickets", async () => {
        const priorityTickets = [
            { ...backlogTickets[0], title: "High priority work", priority_level: "HIGH" as const },
            { ...backlogTickets[1], id: 31, title: "Medium priority work", priority_level: "MEDIUM" as const },
            {
                ...backlogTickets[0],
                id: 32,
                title: "Low priority work",
                priority_level: "LOW" as const,
                sprint: sprintFiveFixture.id,
            },
        ];
        server.use(
            ...createSprintPlanningHandlers({
                sprints: [sprintFiveFixture],
                teams: teamFixtures,
                capacities: capacityFixtures,
                tickets: priorityTickets,
            })
        );
        renderSprintPlanning(<SprintPlanning />);
        await openOverview();

        const backlog = await screen.findByRole("region", { name: "Product Backlog" });
        for (const [title, priority] of [
            ["High priority work", "High"],
            ["Medium priority work", "Medium"],
        ]) {
            const card = (await within(backlog).findByText(title)).closest("article");
            if (!card) throw new Error(`${title} card was not rendered.`);
            expect(within(card).getByText(priority)).toBeInTheDocument();
        }

        const sprintColumn = screen.getByRole("region", { name: "Sprint 5" });
        const plannedCard = within(sprintColumn).getByText("Low priority work").closest("article");
        if (!plannedCard) throw new Error("Planned ticket card was not rendered.");
        expect(within(plannedCard).getByText("Low")).toBeInTheDocument();

        fireEvent.click(within(sprintColumn).getByRole("button", { name: /Sprint 5/ }));
        const sprintBacklog = await screen.findByRole("region", { name: "Sprint Backlog" });
        const detailedCard = within(sprintBacklog).getByText("Low priority work").closest("article");
        if (!detailedCard) throw new Error("Sprint backlog ticket was not rendered.");
        expect(within(detailedCard).getByText("Low")).toBeInTheDocument();
    });

    it("shows priority in the shared ticket details view", async () => {
        server.use(
            ...createSprintPlanningHandlers({
                sprints: [sprintFiveFixture],
                teams: teamFixtures,
                capacities: capacityFixtures,
                tickets: [{ ...backlogTickets[0], priority_level: "HIGH" }],
            })
        );
        renderSprintPlanning(<SprintPlanning />);
        await openOverview();
        fireEvent.click(await screen.findByText("Implement login"));

        const details = await screen.findByRole("dialog");
        expect(within(details).getByText("Priority")).toBeInTheDocument();
        expect(within(details).getByText("High")).toBeInTheDocument();
    });

    it("opens shared ticket details and role-gated editing from sprint overview tickets", async () => {
        server.use(
            ...createSprintPlanningHandlers({
                sprints: [sprintFiveFixture],
                teams: teamFixtures,
                capacities: capacityFixtures,
                tickets: [{
                    ...backlogTickets[0],
                    title: "Planned overview ticket",
                    sprint: sprintFiveFixture.id,
                    priority_level: "HIGH",
                }],
            })
        );
        renderSprintPlanning(<SprintPlanning />);
        await openOverview();

        const sprintColumn = screen.getByRole("region", { name: "Sprint 5" });
        fireEvent.click(await within(sprintColumn).findByText("Planned overview ticket"));

        const details = await screen.findByRole("dialog");
        expect(within(details).getByText("Planned overview ticket")).toBeInTheDocument();
        fireEvent.click(within(details).getByRole("button", { name: "Edit Ticket" }));
        expect(await screen.findByRole("button", { name: "Save Changes" })).toBeInTheDocument();
    });

    it("renders sprint tickets without per-column search or filters", async () => {
        const sprintSix = sprintFixtures.find(({ id }) => id === 6);
        if (!sprintSix) throw new Error("Sprint 6 fixture is missing.");

        const platformTicket = {
            ...backlogTickets[0],
            id: 41,
            title: "Platform sprint work",
            sprint: sprintFiveFixture.id,
            teams: [1],
        };
        const integrationTicket = {
            ...backlogTickets[0],
            id: 42,
            title: "Integration sprint work",
            sprint: sprintFiveFixture.id,
            teams: [2],
        };
        const otherSprintTicket = {
            ...backlogTickets[0],
            id: 43,
            title: "Other sprint work",
            sprint: sprintSix.id,
            teams: [2],
        };
        server.use(
            ...createSprintPlanningHandlers({
                sprints: [sprintFiveFixture, sprintSix],
                teams: teamFixtures,
                capacities: capacityFixtures,
                tickets: [platformTicket, integrationTicket, otherSprintTicket],
            })
        );
        saveSessionUser({
            id: 1,
            username: "owner",
            first_name: "Product",
            last_name: "Owner",
            role: "PRODUCT_OWNER",
        });
        renderSprintPlanning(<SprintPlanning />);
        await openOverview();

        const sprintFive = screen.getByRole("region", { name: "Sprint 5" });
        const sprintSixColumn = screen.getByRole("region", { name: "Sprint 6" });
        expect(within(sprintFive).queryByRole("textbox", {
            name: "Search Sprint 5 tickets",
        })).not.toBeInTheDocument();
        expect(within(sprintFive).queryByRole("button", {
            name: "Filter tickets",
        })).not.toBeInTheDocument();
        expect(within(sprintFive).queryByRole("button", {
            name: /Remove .* from sprint/,
        })).not.toBeInTheDocument();
        const platformCard = (await within(sprintFive).findByText("Platform sprint work"))
            .closest("article");
        if (!platformCard) throw new Error("Platform ticket was not rendered.");
        expect(within(platformCard).getByText("Platform")).toBeInTheDocument();
        expect(within(sprintFive).getByText("Integration sprint work")).toBeInTheDocument();
        expect(await within(sprintSixColumn).findByText("Other sprint work")).toBeInTheDocument();
    });

    it("filters sprints by overlapping date range", async () => {
        server.use(
            ...createSprintPlanningHandlers({
                sprints: sprintFixtures,
                teams: teamFixtures,
                capacities: capacityFixtures,
            })
        );
        renderSprintPlanning(<SprintPlanning />);
        await openOverview();

        const sprintArea = screen.getByRole("region", { name: "Sprints" });
        fireEvent.change(within(sprintArea).getByLabelText("Sprint range start date"), {
            target: { value: "2026-12-10" },
        });
        fireEvent.change(within(sprintArea).getByLabelText("Sprint range end date"), {
            target: { value: "2026-12-16" },
        });

        expect(within(sprintArea).getByRole("region", { name: "Sprint 5" })).toBeInTheDocument();
        expect(within(sprintArea).getByRole("region", { name: "Sprint 6" })).toBeInTheDocument();
        expect(within(sprintArea).queryByRole("region", { name: "Sprint 3" })).not.toBeInTheDocument();

        fireEvent.change(within(sprintArea).getByRole("textbox", { name: "Search sprints by name" }), {
            target: { value: "Sprint 5" },
        });
        expect(within(sprintArea).getByRole("region", { name: "Sprint 5" })).toBeInTheDocument();
        expect(within(sprintArea).queryByRole("region", { name: "Sprint 6" })).not.toBeInTheDocument();
    });

    it("shows only current and future sprints in the overview", async () => {
        const today = getTodayDateInputValue();
        server.use(
            ...createSprintPlanningHandlers({
                sprints: [
                    {
                        id: 8,
                        name: "Ended Sprint",
                        start_date: addCalendarDays(today, -44),
                        end_date: addCalendarDays(today, -30),
                        goal: "",
                        status: "Planning",
                    },
                    {
                        id: 9,
                        name: "Current Sprint",
                        start_date: addCalendarDays(today, -6),
                        end_date: addCalendarDays(today, 30),
                        goal: "",
                        status: "Active",
                    },
                    {
                        id: 10,
                        name: "Future Sprint",
                        start_date: addCalendarDays(today, 31),
                        end_date: addCalendarDays(today, 44),
                        goal: "",
                        status: "Planning",
                    },
                ],
                tickets: [],
            })
        );
        renderSprintPlanning(<SprintPlanning />);

        expect(await screen.findByRole("heading", { name: "Sprint Planning Overview" }))
            .toBeInTheDocument();
        const sprintArea = screen.getByRole("region", { name: "Sprints" });
        expect(await within(sprintArea).findByRole("region", { name: "Current Sprint" }))
            .toBeInTheDocument();
        expect(within(sprintArea).queryByRole("region", { name: "Ended Sprint" }))
            .not.toBeInTheDocument();
        expect(within(sprintArea).getByRole("region", { name: "Future Sprint" }))
            .toBeInTheDocument();
    });

    it("uses the shared empty state instead of a drop zone in empty sprint columns", async () => {
        server.use(
            ...createSprintPlanningHandlers({
                sprints: [sprintFiveFixture],
                tickets: [],
            })
        );
        renderSprintPlanning(<SprintPlanning />);
        await openOverview();

        const sprintColumn = screen.getByRole("region", { name: "Sprint 5" });
        expect(await within(sprintColumn).findByText("No tickets here")).toBeInTheDocument();
        expect(within(sprintColumn).queryByText("Drop ticket here")).not.toBeInTheDocument();
    });

    it("renders tickets without priority values safely", async () => {
        const { priority_level: _priorityLevel, ...ticketWithoutPriority } = backlogTickets[0];
        server.use(
            ...createSprintPlanningHandlers({
                sprints: [sprintFiveFixture],
                tickets: [ticketWithoutPriority],
            })
        );
        renderSprintPlanning(<SprintPlanning />);
        await openOverview();

        const backlog = await screen.findByRole("region", { name: "Product Backlog" });
        const card = (await within(backlog).findByText("Implement login")).closest("article");
        if (!card) throw new Error("Ticket without priority was not rendered.");
        expect(within(card).getByText("-", { exact: true })).toBeInTheDocument();
    });

    it("labels unestimated sprint tickets", async () => {
        server.use(
            ...createSprintPlanningHandlers({
                sprints: [sprintFiveFixture],
                tickets: [{
                    ...backlogTickets[0],
                    estimate_points: null,
                    sprint: sprintFiveFixture.id,
                }],
            })
        );
        renderSprintPlanning(<SprintPlanning />);
        await openOverview();

        const sprintColumn = screen.getByRole("region", { name: "Sprint 5" });
        const card = (await within(sprintColumn).findByText("Implement login")).closest("article");
        if (!card) throw new Error("Sprint ticket card was not rendered.");
        expect(within(card).getByText("Not estimated")).toBeInTheDocument();
    });

    it("does not render an empty description for sprint tickets", async () => {
        server.use(
            ...createSprintPlanningHandlers({
                sprints: [sprintFiveFixture],
                tickets: [{
                    ...backlogTickets[0],
                    description: "",
                    sprint: sprintFiveFixture.id,
                }],
            })
        );
        renderSprintPlanning(<SprintPlanning />);

        await openSprintDetails();

        expect(screen.queryByText("No description provided.")).not.toBeInTheDocument();
    });

    it("lists active teams in the ticket assignment dialog", async () => {
        server.use(
            ...createSprintPlanningHandlers({
                sprints: [sprintFiveFixture],
                teams: teamFixtures,
                capacities: capacityFixtures,
                tickets: [{ ...backlogTickets[0], sprint: sprintFiveFixture.id, teams: [1] }],
            })
        );
        renderSprintPlanning(<SprintPlanning />);

        await openSprintDetails();
        fireEvent.click(await screen.findByRole("button", { name: "Add teams to Implement login" }));
        expect(screen.getByRole("checkbox", { name: "Platform" })).toBeChecked();
        expect(screen.getByRole("checkbox", { name: "Integration" })).not.toBeChecked();
        expect(screen.getAllByRole("checkbox")).toHaveLength(2);
    });

    it("shows planned points against total capacity and completed against assigned points in sprint details", async () => {
        const formatPoints = new Intl.NumberFormat("en-GB");
        const tickets = [
            {
                ...backlogTickets[0],
                sprint: sprintFiveFixture.id,
                status: "IN_PROGRESS",
                teams: [1],
            },
            {
                ...backlogTickets[1],
                sprint: sprintFiveFixture.id,
                status: "DONE",
                teams: [],
            },
            {
                ...backlogTickets[1],
                id: 3,
                title: "Large estimate ticket",
                estimate_points: 32767,
                sprint: sprintFiveFixture.id,
                status: "TODO",
                teams: [],
            },
        ];

        // Extracts teams that are active in the sprint
        const activeTeamIds = new Set(
            teamFixtures.filter((team) => team.is_active).map((team) => team.id)
        );

        // Extracts the capacity of the active teams and sums them up
        const totalCapacity = capacityFixtures
            .filter((capacity) => activeTeamIds.has(capacity.team))
            .reduce((sum, capacity) => sum + (capacity.capacity_points ?? 0), 0);

        // Selects the tickets assigned to at least one team and sums the estimates
        const assignedPoints = tickets
            .filter((ticket) => ticket.teams.length > 0)
            .reduce((sum, ticket) => sum + (ticket.estimate_points ?? 0), 0);

        // Calculates total sprint planned points
        const plannedPoints = tickets.reduce(
            (sum, ticket) => sum + (ticket.estimate_points ?? 0),
            0
        );

        // Selects tickets with status done and sums the estimates together
        const completedPoints = tickets
            .filter((ticket) => ticket.status === "DONE")
            .reduce((sum, ticket) => sum + (ticket.estimate_points ?? 0), 0);

        server.use(
            ...createSprintPlanningHandlers({
                sprints: [sprintFiveFixture],
                teams: teamFixtures,
                capacities: capacityFixtures,
                tickets,
            })
        );
        renderSprintPlanning(<SprintPlanning />);

        await openSprintDetails();

        // planning open: load & assignment
        expect(await screen.findByText("Planned/Capacity")).toBeInTheDocument();
        expect(
            screen.getByText(
                `${formatPoints.format(plannedPoints)} / ${formatPoints.format(totalCapacity)} pts`
            )
        ).toBeInTheDocument();

        expect(screen.getByText("Assigned/Planned")).toBeInTheDocument();
        expect(
            screen.getByText(
                `${formatPoints.format(assignedPoints)} / ${formatPoints.format(plannedPoints)} pts`
            )
        ).toBeInTheDocument();

        // planning closed: the progress
        fireEvent.click(await screen.findByRole("button", { name: "Close Planning" }));
        expect(
            await screen.findByText(
                `${formatPoints.format(completedPoints)} / ${formatPoints.format(plannedPoints)} pts`
            )
        ).toBeInTheDocument();
    });

    it("shows sprint duration choices in a styled dropdown", async () => {
        renderSprintPlanning(<SprintPlanning />);

        await openOverview();
        fireEvent.click(await screen.findByRole("button", { name: "+ New Sprint" }));
        const durationPicker = screen.getByRole("combobox", { name: "Duration" });
        expect(durationPicker).toHaveTextContent("2 weeks");

        fireEvent.click(durationPicker);
        const durationOptions = within(
            screen.getByRole("listbox", { name: "Sprint duration" })
        );
        expect(durationOptions.getAllByRole("option").map((option) => option.textContent))
            .toEqual(["1 week", "2 weeks", "3 weeks", "4 weeks", "Custom"]);
        expect(durationOptions.getByRole("option", { name: "2 weeks" }))
            .toHaveAttribute("aria-selected", "true");

        fireEvent.click(durationOptions.getByRole("option", { name: "3 weeks" }));
        expect(durationPicker).toHaveTextContent("3 weeks");
        expect(durationPicker).toHaveAttribute("aria-expanded", "false");

        fireEvent.click(durationPicker);
        fireEvent.click(
            within(screen.getByRole("listbox", { name: "Sprint duration" }))
                .getByRole("option", { name: "Custom" })
        );
        expect(screen.getByRole("spinbutton", { name: "Duration in days" })).toHaveValue(14);
    });

    it("restores the selected sprint after remounting", async () => {
        server.use(
            ...createSprintPlanningHandlers({
                sprints: sprintFixtures,
                teams: teamFixtures,
                capacities: capacityFixtures,
            })
        );
        const firstRender = renderSprintPlanning(<SprintPlanning />);

        await openOverview();
        fireEvent.click(await screen.findByRole("button", { name: /Sprint 5/ }));
        expect(await screen.findByRole("heading", { name: "Sprint 5" })).toBeInTheDocument();

        firstRender.unmount();
        renderSprintPlanning(<SprintPlanning />);

        expect(await screen.findByRole("heading", { name: "Sprint 5" })).toBeInTheDocument();
    });

    it("preserves ticket team assignments when dragging it into a sprint", async () => {
        const ticketToMove = { ...backlogTickets[0], teams: [1, 2] };
        let movePayload: { sprint?: number | null; teams?: number[] } | undefined;
        server.use(
            ...createSprintPlanningHandlers({
                sprints: [sprintFiveFixture],
                teams: teamFixtures,
                capacities: capacityFixtures,
                tickets: [ticketToMove, backlogTickets[1]],
                onTicketPatch: (_ticketId, payload) => {
                    movePayload = payload;
                },
            })
        );
        renderSprintPlanning(<SprintPlanning />);
        await openOverview();

        const backlog = await screen.findByRole("region", { name: "Product Backlog" });
        const card = (await within(backlog).findByText("Implement login")).closest("article");
        if (!card) throw new Error("Backlog ticket card was not rendered.");

        const dataTransfer = createDataTransfer();
        fireEvent.dragStart(card, { dataTransfer });
        const sprintColumn = screen.getByRole("region", { name: "Sprint 5" });
        fireEvent.drop(sprintColumn, { dataTransfer });

        await within(sprintColumn).findByText("Implement login");
        await waitFor(() => {
            expect(movePayload).toEqual({ sprint: sprintFiveFixture.id });
        });
        fireEvent.click(within(sprintColumn).getByRole("button", { name: /Sprint 5/ }));
        const sprintBacklog = await screen.findByRole("region", { name: "Sprint Backlog" });
        const cardArticle = within(sprintBacklog).getByText("Implement login").closest("article");
        if (!cardArticle) throw new Error("Sprint backlog ticket was not rendered.");
        expect(cardArticle).toHaveTextContent("Platform");
        expect(cardArticle).toHaveTextContent("Integration");
    });

    it.each(allRoles)("lets %s change the teams of tickets in the sprint details (BL-8)", async (role) => {
        const plannedTickets = [
            { ...backlogTickets[0], sprint: sprintFiveFixture.id, teams: [1] },
            { ...backlogTickets[1], sprint: sprintFiveFixture.id, teams: [1] },
        ];
        server.use(
            ...createSprintPlanningHandlers({
                sprints: [sprintFiveFixture],
                teams: teamFixtures,
                capacities: capacityFixtures,
                tickets: plannedTickets,
                userTeamsBySprint: { [sprintFiveFixture.id]: 1 },
            })
        );
        signInAs(role);
        renderSprintPlanning(<SprintPlanning />);

        await openOverview();
        await openSprintDetails();
        const addTeamButtons = await screen.findAllByRole("button", { name: /^Add teams to / });
        expect(addTeamButtons).toHaveLength(plannedTickets.length);
        fireEvent.click(addTeamButtons[0]);

        expect(screen.getByRole("checkbox", { name: "Platform" })).toBeChecked();
        expect(screen.getByRole("checkbox", { name: "Integration" })).not.toBeChecked();
        fireEvent.click(screen.getByRole("checkbox", { name: "Integration" }));
        fireEvent.click(screen.getByRole("button", { name: "Save" }));

        expect(await screen.findByRole("status")).toHaveTextContent("Team assignments updated.");
        const updatedTicket = screen.getByText(plannedTickets[0].title).closest("article");
        if (!updatedTicket) throw new Error("Updated sprint ticket was not rendered.");
        expect(within(updatedTicket).getByText("Integration")).toBeInTheDocument();

        fireEvent.click(within(updatedTicket).getByRole("button", {
            name: "Remove Integration from Implement login",
        }));
        expect(await screen.findByRole("status")).toHaveTextContent("Team assignments updated.");
        await waitFor(() => {
            expect(within(updatedTicket).queryByText("Integration")).not.toBeInTheDocument();
        });
    });

    it.each(allRoles)("lets %s remove teams from backlog and planned overview cards (BL-8)", async (role) => {
        server.use(
            ...createSprintPlanningHandlers({
                sprints: [sprintFiveFixture],
                teams: teamFixtures,
                capacities: capacityFixtures,
                tickets: [
                    { ...backlogTickets[0], teams: [1, 2] },
                    {
                        ...backlogTickets[1],
                        id: 33,
                        sprint: sprintFiveFixture.id,
                        teams: [1, 2],
                    },
                ],
            })
        );
        signInAs(role);
        renderSprintPlanning(<SprintPlanning />);
        await openOverview();

        const backlog = screen.getByRole("region", { name: "Product Backlog" });
        await within(backlog).findByText("Implement login");
        const backlogCard = within(backlog).getByText("Implement login").closest("article");
        if (!backlogCard) throw new Error("Backlog ticket card was not rendered.");
        fireEvent.click(within(backlogCard).getByRole("button", {
            name: "Remove Integration from Implement login",
        }));
        expect(await screen.findByRole("status")).toHaveTextContent("Team assignments updated.");
        await waitFor(() => {
            expect(within(backlogCard).queryByText("Integration")).not.toBeInTheDocument();
        });
        expect(within(backlogCard).getByText("Platform")).toBeInTheDocument();

        const sprintColumn = screen.getByRole("region", { name: "Sprint 5" });
        const sprintCard = within(sprintColumn).getByText("Set up CI pipeline").closest("article");
        if (!sprintCard) throw new Error("Planned sprint ticket card was not rendered.");
        fireEvent.click(within(sprintCard).getByRole("button", {
            name: "Remove Integration from Set up CI pipeline",
        }));
        expect(await screen.findByRole("status")).toHaveTextContent("Team assignments updated.");
        await waitFor(() => {
            expect(within(sprintCard).queryByText("Integration")).not.toBeInTheDocument();
        });
        expect(within(sprintCard).getByText("Platform")).toBeInTheDocument();
        fireEvent.click(within(sprintCard).getByRole("button", {
            name: "Remove Platform from Set up CI pipeline",
        }));
        expect(await screen.findByRole("status")).toHaveTextContent("Team assignments updated.");
        expect(await within(sprintCard).findByText("Unassigned")).toBeInTheDocument();
    });

    it("opens the existing edit form from a ticket details modal", async () => {
        server.use(
            ...createSprintPlanningHandlers({
                sprints: [sprintFiveFixture],
                teams: teamFixtures,
                capacities: capacityFixtures,
                tickets: [{ ...backlogTickets[0], sprint: sprintFiveFixture.id, teams: [1] }],
            })
        );
        renderSprintPlanning(<SprintPlanning />);
        await openOverview();

        fireEvent.click(await screen.findByText(backlogTickets[0].title));
        fireEvent.click(await screen.findByRole("button", { name: "Edit Ticket" }));

        expect(await screen.findByRole("button", { name: "Save Changes" })).toBeInTheDocument();
        expect(screen.getByText("Assigned Teams")).toBeInTheDocument();
        expect(screen.queryByText("Assignees", { exact: true })).not.toBeInTheDocument();
        expect(
            screen.getByLabelText("Status").parentElement?.nextElementSibling
        ).toBe(screen.getByLabelText("Parent Ticket").parentElement);
    });

    it.each(allRoles)("lets %s edit a ticket and its teams (BL-2, BL-8)", async (role) => {
        const ticket = { ...backlogTickets[0], sprint: null, teams: [1] };
        let receivedPayload: Partial<BacklogTicket> | undefined;
        server.use(...createSprintPlanningHandlers({
            sprints: [sprintFiveFixture],
            teams: teamFixtures,
            capacities: capacityFixtures,
            tickets: [ticket],
            userTeamsBySprint: { [sprintFiveFixture.id]: teamFixtures[0].id },
        }));
        server.use(http.patch(API_ENDPOINTS.TICKET_DETAIL(ticket.id), async ({ request }) => {
            receivedPayload = await request.json() as Partial<BacklogTicket>;
            return HttpResponse.json({ ...ticket, ...receivedPayload });
        }));
        signInAs(role);
        renderSprintPlanning(<SprintPlanning />);
        await openOverview();

        const backlog = await screen.findByRole("region", { name: "Product Backlog" });
        fireEvent.click(await within(backlog).findByText(ticket.title));
        const details = await screen.findByRole("dialog", {
            name: /View Ticket/i,
        });

        fireEvent.click(
            within(details).getByRole("button", { name: "Edit Ticket" })
        );

        const editDialog = await screen.findByRole("dialog", {
            name: /Edit Ticket/i,
        });

        await waitFor(() => {
            expect(within(editDialog).getByLabelText("Title *")).toHaveValue(ticket.title);
        });
        expect(within(editDialog).queryByText("Assignees", { exact: true }))
            .not.toBeInTheDocument();
        fireEvent.change(within(editDialog).getByLabelText("Title *"), {
            target: { value: "Updated title" },
        });
        fireEvent.click(await within(editDialog).findByRole("checkbox", { name: "Integration" }));
        fireEvent.click(within(editDialog).getByRole("button", { name: "Save Changes" }));

        await waitFor(() => {
            expect(receivedPayload).toMatchObject({
                title: "Updated title",
                teams: [1, 2],
            });
        });
        expect(receivedPayload).not.toHaveProperty("assignees");
        const updatedCard = (await within(backlog).findByText("Updated title")).closest("article")!;
        expect(within(updatedCard).getByText("Integration")).toBeInTheDocument();
    });

    it("shows the name of a team that isn't in the ticket's sprint", async () => {
        server.use(...createSprintPlanningHandlers({
            sprints: [sprintFiveFixture],
            tickets: [{ ...backlogTickets[0], sprint: 5, teams: [2] }],
        }));
        server.use(http.get(API_ENDPOINTS.TEAMS, ({ request }) =>
            HttpResponse.json(
                new URL(request.url).searchParams.has("sprint")
                    ? [teamFixtures[0]]
                    : teamFixtures
            )
        ));
        renderSprintPlanning(<SprintPlanning />);
        await openOverview();

        const column = screen.getByRole("region", { name: "Sprint 5" });
        expect(await within(column).findByText("Integration")).toBeInTheDocument();
        const backlog = await openSprintDetails();
        expect(await within(backlog).findByText("Integration")).toBeInTheDocument();
        expect(screen.queryByText("Team 2")).not.toBeInTheDocument();
    });

    describe("moving a ticket removes what doesn't fit the sprint (BR-14, UC-12)", () => {
        // Platform (1) is in every sprint, Integration (2) only in Sprint 5.
        // Ana is in Platform and Marko in Integration.
        const setUp = async (
            sprint: number | null,
            teams = [1, 2],
            otherTickets: BacklogTicket[] = []
        ) => {
            const ticket = { ...backlogTickets[0], sprint, teams, assignees: [101, 102] };
            const patches: unknown[] = [];
            const membership = (id: number, user: number, team: number, sprintId: number) =>
                ({ id, user, team, sprint: sprintId, role: "DEVELOPER" as const });
            const user = (id: number, first_name: string) => ({
                id, username: first_name, email: "", first_name, last_name: "",
                role: "DEVELOPER", is_active: true,
            });
            server.use(...createSprintPlanningHandlers({
                capacities: capacityFixtures,
                tickets: [ticket, ...otherTickets],
                memberships: [
                    membership(1, 101, 1, 5), membership(2, 102, 2, 5), membership(3, 101, 1, 6),
                ],
                onTicketPatch: (_ticketId, payload) => patches.push(payload),
            }));
            server.use(
                http.get(API_ENDPOINTS.TEAMS, ({ request }) => HttpResponse.json(
                    new URL(request.url).searchParams.get("sprint") === "6"
                        ? [teamFixtures[0]]
                        : teamFixtures
                )),
                http.get(API_ENDPOINTS.USERS, () =>
                    HttpResponse.json([user(101, "Ana"), user(102, "Marko")])
                )
            );
            renderSprintPlanning(<SprintPlanning />);
            await openOverview();
            const column = (name: string) => screen.getByRole("region", { name });
            const drag = async (to: string, title = ticket.title) => {
                const card = (await screen.findByText(title)).closest("article")!;
                const dataTransfer = createDataTransfer();
                fireEvent.dragStart(card, { dataTransfer });
                fireEvent.drop(column(to), { dataTransfer });
            };
            return { ticket, patches, column, drag };
        };
        const removed = (dialog: HTMLElement) =>
            within(dialog).getAllByRole("listitem").map((item) => item.textContent);

        it("warns about teams and assignees before a dragged ticket is moved", async () => {
            const { ticket, patches, column, drag } = await setUp(5);
            await drag("Sprint 6");

            const warning = await screen.findByRole("dialog", { name: "Change sprint?" });
            expect(warning).toHaveTextContent("not in Sprint 6");
            expect(removed(warning)).toEqual(["Integration", "Marko"]);
            expect(patches).toEqual([]);
            fireEvent.click(within(warning).getByRole("button", { name: "Change Sprint" }));

            expect(await within(column("Sprint 6")).findByText(ticket.title)).toBeInTheDocument();
            expect(patches).toEqual([{ sprint: 6 }]);
        });

        it("doesn't move a dragged ticket when the warning is cancelled", async () => {
            const { ticket, patches, column, drag } = await setUp(5);
            await drag("Sprint 6");
            const warning = await screen.findByRole("dialog", { name: "Change sprint?" });
            fireEvent.click(within(warning).getByRole("button", { name: "Cancel" }));

            expect(warning).not.toBeInTheDocument();
            expect(within(column("Sprint 5")).getByText(ticket.title)).toBeInTheDocument();
            expect(patches).toEqual([]);
        });

        it("moves a dragged ticket without asking when everything fits", async () => {
            const { ticket, patches, column, drag } = await setUp(null);
            await drag("Sprint 5");

            expect(await within(column("Sprint 5")).findByText(ticket.title)).toBeInTheDocument();
            expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
            expect(patches).toEqual([{ sprint: 5 }]);
        });

        it("never asks when a ticket goes back to the backlog", async () => {
            const { ticket, patches, column, drag } = await setUp(6);
            await drag("Product Backlog");

            expect(await within(column("Product Backlog")).findByText(ticket.title))
                .toBeInTheDocument();
            expect(patches).toEqual([{ sprint: null }]);
        });

        it("warns about the assignees of a team removed from its chip", async () => {
            const { ticket, patches, column } = await setUp(5);
            const removeTeam = async () => fireEvent.click(
                await within(column("Sprint 5")).findByRole("button", {
                    name: `Remove Integration from ${ticket.title}`,
                })
            );
            await removeTeam();
            const warning = await screen.findByRole("dialog", { name: "Remove assignees?" });
            expect(removed(warning)).toEqual(["Marko"]);
            fireEvent.click(within(warning).getByRole("button", { name: "Cancel" }));
            expect(patches).toEqual([]);

            await removeTeam();
            fireEvent.click(await screen.findByRole("button", { name: "Change Teams" }));
            await waitFor(() => expect(patches).toEqual([{ teams: [1] }]));
        });

        it("warns about someone assigned after the page was opened", async () => {
            const { ticket, column, drag } = await setUp(5);
            server.use(http.get("/api/tickets/:ticketId/", () =>
                HttpResponse.json({ ...ticket, assignees: [101, 102, 103] })
            ));
            await drag("Sprint 6");
            const moveWarning = await screen.findByRole("dialog", { name: "Change sprint?" });
            expect(removed(moveWarning)).toEqual(["Integration", "Marko", "User #103"]);
            fireEvent.click(within(moveWarning).getByRole("button", { name: "Cancel" }));

            const chip = within(column("Sprint 5")).getByRole("button", {
                name: `Remove Integration from ${ticket.title}`,
            });
            await waitFor(() => expect(chip).toBeEnabled());
            fireEvent.click(chip);
            const teamWarning = await screen.findByRole("dialog", { name: "Remove assignees?" });
            expect(removed(teamWarning)).toEqual(["Marko", "User #103"]);
        });

        it("asks about each ticket when two are moved in a row", async () => {
            const other = {
                ...backlogTickets[0], id: 900, title: "Second moved ticket",
                sprint: 5, teams: [2], assignees: [],
            };
            const { ticket, patches, column, drag } = await setUp(5, [1, 2], [other]);
            await drag("Sprint 6");
            await drag("Sprint 6", other.title);

            // Whichever is ready first, both are asked and both are moved.
            const asked: string[] = [];
            for (let count = 0; count < 2; count += 1) {
                const warning = await screen.findByRole("dialog", { name: "Change sprint?" });
                asked.push(within(warning).getByText(/^Ticket:/).textContent!);
                // Leave time for the other warning to arrive while this one is open.
                await new Promise((resolve) => setTimeout(resolve, 100));
                fireEvent.click(within(warning).getByRole("button", { name: "Change Sprint" }));
                await waitFor(() => expect(patches).toHaveLength(count + 1));
            }
            expect(asked.sort()).toEqual(
                [`Ticket: ${ticket.title}`, `Ticket: ${other.title}`].sort()
            );
            expect(await within(column("Sprint 6")).findByText(ticket.title)).toBeInTheDocument();
            expect(await within(column("Sprint 6")).findByText(other.title)).toBeInTheDocument();
        });

        it("disables the team chips of a ticket while it is being saved", async () => {
            const { ticket, patches, column } = await setUp(5);
            const chip = (team: string) => within(column("Sprint 5")).queryByRole("button", {
                name: `Remove ${team} from ${ticket.title}`,
            });
            await waitFor(() => expect(chip("Platform")).toBeInTheDocument());
            fireEvent.click(chip("Integration")!);
            expect(chip("Platform")).toBeDisabled();
            fireEvent.click(chip("Platform")!);
            fireEvent.click(await screen.findByRole("button", { name: "Change Teams" }));

            await waitFor(() => expect(chip("Integration")).not.toBeInTheDocument());
            await waitFor(() => expect(chip("Platform")).toBeEnabled());
            expect(patches).toEqual([{ teams: [1] }]);
        });

        it("warns about the assignees when the teams change in Edit Ticket", async () => {
            const { ticket, patches } = await setUp(5);
            fireEvent.click(await screen.findByText(ticket.title));
            fireEvent.click(await screen.findByRole("button", { name: "Edit Ticket" }));
            await screen.findByDisplayValue(ticket.title);
            const save = () =>
                fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
            fireEvent.click(await screen.findByRole("checkbox", { name: "Integration" }));
            save();

            const warning = await screen.findByRole("dialog", { name: "Remove assignees?" });
            expect(removed(warning)).toEqual(["Marko"]);
            expect(patches).toEqual([]);
            fireEvent.click(within(warning).getByRole("button", { name: "Save Changes" }));
            await waitFor(() =>
                expect(patches).toEqual([expect.objectContaining({ teams: [1] })])
            );
        });

        it("offers any active team for a backlog ticket in Assign teams", async () => {
            const { ticket } = await setUp(null, []);
            server.use(http.get(API_ENDPOINTS.TEAMS, () => HttpResponse.json([])));
            fireEvent.click(await screen.findByRole("button", {
                name: `Add teams to ${ticket.title}`,
            }));
            expect(await screen.findByRole("checkbox", { name: "Platform" })).toBeInTheDocument();
            expect(screen.getByRole("checkbox", { name: "Integration" })).toBeInTheDocument();
        });
    });

    describe("sprint in Edit Ticket", () => {
        const openEdit = async (sprint: number | null) => {
            const ticket = { ...backlogTickets[0], sprint, teams: [1, 2] };
            const patches: unknown[] = [];
            server.use(
                // Integration (2) is only in Sprint 5
                http.get(API_ENDPOINTS.TEAMS, ({ request }) =>
                    HttpResponse.json(
                        new URL(request.url).searchParams.get("sprint") === "6"
                            ? [teamFixtures[0]]
                            : teamFixtures
                    )
                ),
                ...createSprintPlanningHandlers({
                    capacities: capacityFixtures,
                    tickets: [ticket],
                    onTicketPatch: (_ticketId, payload) => patches.push(payload),
                }).filter(({ info }) =>
                    !(info.method === "GET" && info.path === API_ENDPOINTS.TEAMS)
                )
            );
            renderSprintPlanning(<SprintPlanning />);
            await openOverview();
            const column = (name: string) => screen.getByRole("region", { name });
            const open = async () => {
                fireEvent.click(await screen.findByText(ticket.title));
                const details = await screen.findByRole("dialog", { name: /View Ticket/ });
                const sprintField = within(details)
                    .getByText("Sprint", { exact: true }).parentElement;
                fireEvent.click(within(details).getByRole("button", { name: "Edit Ticket" }));
                const select = await screen.findByRole("combobox", { name: "Sprint" });
                await screen.findByDisplayValue(ticket.title);
                await waitFor(() => expect(select).toBeEnabled());
                return { select, sprintField };
            };
            return { ticket, patches, column, open };
        };
        const choose = (select: HTMLElement, name: RegExp) => {
            fireEvent.click(select);
            fireEvent.click(screen.getByRole("option", { name }));
        };

        it("moves the ticket to the column of the new sprint, without the other teams", async () => {
            const { ticket, patches, column, open } = await openEdit(5);
            const { select, sprintField } = await open();
            expect(sprintField).toHaveTextContent("Sprint 5");
            choose(select, /^Sprint 6/);

            const warning = await screen.findByRole("dialog", { name: "Change sprint?" });
            expect(warning).toHaveTextContent("Integration");
            fireEvent.click(within(warning).getByRole("button", { name: "Change Sprint" }));
            await waitFor(() => expect(select).toBeEnabled());
            fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));

            expect(await within(column("Sprint 6")).findByText(ticket.title)).toBeInTheDocument();
            expect(within(column("Sprint 5")).queryByText(ticket.title)).not.toBeInTheDocument();
            expect(patches).toEqual([expect.objectContaining({ sprint: 6, teams: [1] })]);
        });

        it("doesn't let teams be picked while the new sprint is loading", async () => {
            const { open } = await openEdit(5);
            const { select } = await open();
            const platform = await screen.findByRole("checkbox", { name: "Platform" });
            choose(select, /^No sprint$/);
            expect(platform).toBeDisabled();
            await waitFor(() => expect(select).toHaveTextContent("No sprint"));
            expect(screen.getByRole("checkbox", { name: "Platform" })).toBeEnabled();
        });

        it("moves the ticket back to the backlog, keeping its teams", async () => {
            const { ticket, patches, column, open } = await openEdit(5);
            const { select } = await open();
            choose(select, /^No sprint$/);
            await waitFor(() => expect(select).toHaveTextContent("No sprint"));
            fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));

            expect(await within(column("Product Backlog")).findByText(ticket.title))
                .toBeInTheDocument();
            expect(within(column("Sprint 5")).queryByText(ticket.title)).not.toBeInTheDocument();
            expect(patches).toEqual([expect.objectContaining({ sprint: null, teams: [1, 2] })]);
        });

        it("loads the teams again for the next ticket after a cancelled edit", async () => {
            const { open } = await openEdit(null);
            const { select } = await open();
            choose(select, /^Sprint 6/);
            fireEvent.click(within(
                await screen.findByRole("dialog", { name: "Change sprint?" })
            ).getByRole("button", { name: "Change Sprint" }));
            await waitFor(() =>
                expect(screen.queryByRole("checkbox", { name: "Integration" }))
                    .not.toBeInTheDocument()
            );
            fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

            const reopened = await open();
            expect(reopened.select).toHaveTextContent("No sprint");
            expect(await screen.findByRole("checkbox", { name: "Integration" })).toBeChecked();
        });

        it("doesn't move the ticket out of a sprint whose planning is closed", async () => {
            const { patches, column, open } = await openEdit(5);
            fireEvent.click(within(column("Sprint 5")).getByRole("button", { name: /Sprint 5/ }));
            fireEvent.click(await screen.findByRole("button", { name: /Close Planning/ }));
            fireEvent.click(screen.getByRole("button", { name: /Back to Planning Overview/ }));
            await openOverview();
            const { select } = await open();
            choose(select, /^Sprint 6/);

            expect(await screen.findByText(
                "Open planning before moving tickets to or from this sprint."
            )).toBeVisible();
            expect(select).toHaveTextContent("Sprint 5");
            expect(patches).toEqual([]);
        });
    });

    it("saves a ticket without an estimate (BL-1)", async () => {
        const ticket = { ...backlogTickets[0], estimate_points: null };
        const patches: unknown[] = [];
        server.use(...createSprintPlanningHandlers({
            sprints: [sprintFiveFixture],
            teams: teamFixtures,
            tickets: [ticket],
            onTicketPatch: (_ticketId, payload) => patches.push(payload),
        }));
        renderSprintPlanning(<SprintPlanning />);
        await openOverview();

        fireEvent.click(await screen.findByText(ticket.title));
        fireEvent.click(await screen.findByRole("button", { name: "Edit Ticket" }));
        // The form opens empty, so wait until the ticket's values are filled in.
        expect(await screen.findByDisplayValue(ticket.title)).toBeInTheDocument();
        // A required field would be labelled "Estimate Points *".
        expect(screen.getByLabelText("Estimate Points")).toHaveValue(null);
        fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));

        expect(await screen.findByRole("status")).toHaveTextContent("Ticket updated successfully.");
        expect(patches).toEqual([expect.objectContaining({ estimate_points: null })]);
    });

    it.each([
        ["MEDIUM", "HIGH", "Medium", "High"],
        ["HIGH", "LOW", "High", "Low"],
    ] as const)(
        "updates Sprint Planning ticket priority from %s to %s",
        async (currentPriority, nextPriority, currentLabel, nextLabel) => {
            const ticket = {
                ...backlogTickets[0],
                priority_level: currentPriority,
            };
            let receivedPayload: unknown;
            server.use(
                ...createSprintPlanningHandlers({
                    sprints: [sprintFiveFixture],
                    teams: teamFixtures,
                    capacities: capacityFixtures,
                    tickets: [ticket],
                })
            );
            server.use(
                http.patch(API_ENDPOINTS.TICKET_DETAIL(ticket.id), async ({ request }) => {
                    const payload = await request.json() as {
                        priority_level?: PriorityLevel;
                    };
                    receivedPayload = payload;
                    return HttpResponse.json({
                        ...ticket,
                        priority_level: payload.priority_level ?? ticket.priority_level,
                    });
                })
            );

            renderSprintPlanning(<SprintPlanning />);
            await openOverview();

            const backlog = await screen.findByRole("region", { name: "Product Backlog" });
            fireEvent.click(await within(backlog).findByText(ticket.title));
            const details = await screen.findByRole("dialog", { name: /View Ticket/i, });
            expect(within(details).getByText("Priority")).toBeInTheDocument();
            expect(within(details).getByText(currentLabel)).toBeInTheDocument();
            // Open Edit Ticket once; the form appears after the detail API request completes.
            fireEvent.click(
                within(details).getByRole("button", { name: "Edit Ticket" })
            );
            const editDialog = await screen.findByRole("dialog", {
                name: /Edit Ticket/i,
            });
            const prioritySelect = within(editDialog).getByLabelText(/^Priority/);
            await waitFor(() => expect(prioritySelect).toHaveValue(currentPriority));
            fireEvent.change(prioritySelect, { target: { value: nextPriority } });
            fireEvent.click(within(editDialog).getByRole("button", { name: "Save Changes" }));

            await waitFor(() => {
                expect(receivedPayload).toMatchObject({
                    priority_level: nextPriority,
                });
            });
            expect(await within(backlog).findByText(nextLabel)).toBeInTheDocument();
        }
    );

    it.each(allRoles)("lets %s add teams to Product Backlog overview tickets (BL-8)", async (role) => {
        const backlogTicket = { ...backlogTickets[0], sprint: null, teams: [1] };
        server.use(
            ...createSprintPlanningHandlers({
                sprints: [sprintFiveFixture],
                teams: teamFixtures,
                capacities: capacityFixtures,
                tickets: [backlogTicket],
            })
        );
        signInAs(role);
        renderSprintPlanning(<SprintPlanning />);
        await openOverview();

        const addTeams = await screen.findByRole("button", { name: `Add teams to ${backlogTicket.title}` });
        fireEvent.click(addTeams);
        expect(screen.getByRole("checkbox", { name: "Platform" })).toBeChecked();
        fireEvent.click(screen.getByRole("checkbox", { name: "Integration" }));
        fireEvent.click(screen.getByRole("button", { name: "Save" }));

        expect(await screen.findByRole("status")).toHaveTextContent("Team assignments updated.");
        const backlogPanel = screen.getByRole("region", { name: "Product Backlog" });
        const ticketCard = within(backlogPanel).getByText(backlogTicket.title).closest("article");
        if (!ticketCard) throw new Error("Backlog ticket was not rendered.");
        expect(within(ticketCard).getByText("Integration")).toBeInTheDocument();
    });

    it("does not show placeholder teams when no teams are configured", async () => {
        server.use(
            ...createSprintPlanningHandlers({
                sprints: [sprintFiveFixture],
                teams: [],
                tickets: [{ ...backlogTickets[0], sprint: null, teams: [] }],
            })
        );
        renderSprintPlanning(<SprintPlanning />);
        await openOverview();

        const backlog = await screen.findByRole("region", { name: "Product Backlog" });
        fireEvent.click(await within(backlog).findByRole("button", {
            name: `Add teams to ${backlogTickets[0].title}`,
        }));

        expect(await screen.findByText("No active teams are available.")).toBeInTheDocument();
        expect(screen.queryByRole("checkbox", { name: "Platform" })).not.toBeInTheDocument();
    });

    it("moves tickets from the backlog and between sprint columns", async () => {
        const sprintTicket = { ...backlogTickets[0], sprint: 5, teams: [1] };
        const backlogTicket = { ...backlogTickets[1], sprint: null, teams: [1] };
        server.use(
            ...createSprintPlanningHandlers({
                sprints: sprintFixtures,
                teams: teamFixtures,
                capacities: capacityFixtures,
                tickets: [sprintTicket, backlogTicket],
            })
        );
        renderSprintPlanning(<SprintPlanning />);
        await openOverview();

        const carousel = await screen.findByLabelText("Sprint carousel");
        const backlogPanel = screen.getByRole("region", { name: "Product Backlog" });
        const sprintFive = within(carousel).getByRole("button", { name: /Sprint 5/ }).closest("section");
        const sprintSix = within(carousel).getByRole("button", { name: /Sprint 6/ }).closest("section");
        if (!sprintFive || !sprintSix) throw new Error("Sprint drop columns were not rendered.");

        const data = new Map<string, string>();
        const dataTransfer = {
            setData: (type: string, value: string) => data.set(type, value),
            getData: (type: string) => data.get(type) ?? "",
            effectAllowed: "move",
        };
        const sprintTicketCard = await within(sprintFive).findByText(sprintTicket.title);
        fireEvent.dragStart(sprintTicketCard, { dataTransfer });
        fireEvent.drop(sprintSix, { dataTransfer });

        await within(sprintSix).findByText(sprintTicket.title);
        await waitFor(() => expect(within(sprintFive).queryByText(sprintTicket.title)).not.toBeInTheDocument());

        const backlogTicketTitle = await within(backlogPanel).findByText(backlogTicket.title);
        const backlogCard = backlogTicketTitle.closest("article");
        if (!backlogCard) throw new Error("Backlog ticket was not rendered.");
        fireEvent.dragStart(backlogCard, { dataTransfer });
        fireEvent.drop(sprintSix, { dataTransfer });

        await within(sprintSix).findByText(backlogTicket.title);
        await waitFor(() => {
            expect(within(backlogPanel).queryByText(backlogTicket.title)).not.toBeInTheDocument();
        });
    });

    it("keeps backlog tickets ordered by priority", async () => {
        server.use(
            ...createSprintPlanningHandlers({
                tickets: [...backlogTickets].reverse(),
            })
        );
        renderSprintPlanning(<SprintPlanning />);
        await openOverview();

        const backlog = await screen.findByRole("region", { name: "Product Backlog" });
        await within(backlog).findByText("Implement login");
        const visibleTitles = within(backlog)
            .getAllByRole("article")
            .map((card) => card.querySelector("span[title]")?.textContent);

        expect(visibleTitles).toEqual(["Implement login", "Set up CI pipeline"]);
    });

    it("truncates overview ticket titles consistently and keeps full titles available", async () => {
        const fullTitle = "T".repeat(90);
        const plannedTitle = "P".repeat(90);
        server.use(
            ...createSprintPlanningHandlers({
                sprints: [sprintFiveFixture],
                tickets: [
                    { ...backlogTickets[0], title: fullTitle },
                    {
                        ...backlogTickets[1],
                        id: 33,
                        title: plannedTitle,
                        sprint: sprintFiveFixture.id,
                    },
                ],
            })
        );
        renderSprintPlanning(<SprintPlanning />);
        await openOverview();

        const backlog = await screen.findByRole("region", { name: "Product Backlog" });
        const backlogTitle = await within(backlog).findByTitle(fullTitle);
        expect(backlogTitle).toHaveTextContent(`${"T".repeat(69)}…`);
        expect(backlogTitle.closest("article")).toHaveAttribute("draggable", "true");

        const sprintColumn = screen.getByRole("region", { name: "Sprint 5" });
        const plannedCardTitle = await within(sprintColumn).findByTitle(plannedTitle);
        expect(plannedCardTitle).toHaveTextContent(`${"P".repeat(69)}…`);
    });

    it("keeps sprint tickets and returned backlog tickets ordered by priority", async () => {
        server.use(
            ...createSprintPlanningHandlers({
                sprints: [sprintFiveFixture],
                teams: teamFixtures,
            })
        );
        renderSprintPlanning(<SprintPlanning />);
        await openOverview();

        const backlog = await screen.findByRole("region", { name: "Product Backlog" });
        const sprintColumn = screen.getByRole("region", { name: "Sprint 5" });
        await within(backlog).findByText("Set up CI pipeline");
        const secondTicket = within(backlog).getByText("Set up CI pipeline").closest("article");
        const firstTicket = within(backlog).getByText("Implement login").closest("article");
        if (!secondTicket || !firstTicket) throw new Error("Backlog ticket cards were not rendered.");
        const dataTransfer = createDataTransfer();
        fireEvent.dragStart(secondTicket, { dataTransfer });
        fireEvent.drop(sprintColumn, { dataTransfer });
        await within(sprintColumn).findByText("Set up CI pipeline");
        const secondDataTransfer = createDataTransfer();
        fireEvent.dragStart(firstTicket, { dataTransfer: secondDataTransfer });
        fireEvent.drop(sprintColumn, { dataTransfer: secondDataTransfer });
        await within(sprintColumn).findByText("Implement login");

        const sprintTitles = within(sprintColumn)
            .getAllByRole("article")
            .map((card) => card.querySelector("span[title]")?.textContent?.replace(/^#\d+\s*/, ""));
        expect(sprintTitles).toEqual(["Implement login", "Set up CI pipeline"]);

        const secondSprintCard = within(sprintColumn)
            .getByText("Set up CI pipeline")
            .closest("article");
        if (!secondSprintCard) throw new Error("Second sprint ticket card was not rendered.");
        const returnSecondTicket = createDataTransfer();
        fireEvent.dragStart(secondSprintCard, { dataTransfer: returnSecondTicket });
        fireEvent.drop(backlog, { dataTransfer: returnSecondTicket });
        await waitFor(() => {
            const backlogTitles = within(backlog)
                .getAllByRole("article")
                .map((card) => card.querySelector("span[title]")?.textContent);
            expect(backlogTitles).toEqual(["Set up CI pipeline"]);
        });

        const firstSprintCard = within(sprintColumn)
            .getByText("Implement login")
            .closest("article");
        if (!firstSprintCard) throw new Error("First sprint ticket card was not rendered.");
        const returnFirstTicket = createDataTransfer();
        fireEvent.dragStart(firstSprintCard, { dataTransfer: returnFirstTicket });
        fireEvent.drop(backlog, { dataTransfer: returnFirstTicket });
        await waitFor(() => {
            const backlogTitles = within(backlog)
                .getAllByRole("article")
                .map((card) => card.querySelector("span[title]")?.textContent);
            expect(backlogTitles).toEqual(["Implement login", "Set up CI pipeline"]);
        });
    });

    it("loads team capacity and moves backlog tickets into and out of the draft", async () => {
        server.use(
            ...createSprintPlanningHandlers({
                sprints: [sprintFiveFixture],
                teams: teamFixtures,
                capacities: capacityFixtures,
            })
        );
        renderSprintPlanning(<SprintPlanning />);
        await openOverview();

        const backlog = await screen.findByRole("region", { name: "Product Backlog" });
        const sprintColumn = screen.getByRole("region", { name: "Sprint 5" });
        const card = (await within(backlog).findByText("Implement login")).closest("article");
        if (!card) throw new Error("Backlog ticket card was not rendered.");
        const dataTransfer = createDataTransfer();
        fireEvent.dragStart(card, { dataTransfer });
        fireEvent.drop(sprintColumn, { dataTransfer });

        await within(sprintColumn).findByText("Implement login");
        await waitFor(() => {
            expect(within(backlog).queryByText("Implement login")).not.toBeInTheDocument();
        });
        fireEvent.click(within(sprintColumn).getByRole("button", { name: /Sprint 5/ }));
        const teamsPanel = await screen.findByRole("region", { name: "Teams" });
        expect(await within(teamsPanel).findByText("5/30 pts")).toBeInTheDocument();
        expect(await screen.findByRole("status")).toHaveTextContent("Ticket added to sprint.");

        await openOverview();
        const updatedSprintColumn = screen.getByRole("region", { name: "Sprint 5" });
        const updatedCard = within(updatedSprintColumn)
            .getByText("Implement login")
            .closest("article");
        if (!updatedCard) throw new Error("Updated sprint ticket card was not rendered.");
        const returnTicket = createDataTransfer();
        fireEvent.dragStart(updatedCard, { dataTransfer: returnTicket });
        fireEvent.drop(screen.getByRole("region", { name: "Product Backlog" }), {
            dataTransfer: returnTicket,
        });

        const returnedBacklog = await screen.findByRole("region", { name: "Product Backlog" });
        expect(await within(returnedBacklog).findByText("Implement login")).toBeInTheDocument();
        expect(await screen.findByRole("status")).toHaveTextContent("Ticket returned to backlog.");
    });

    it("searches teams and assigns a ticket to multiple teams from the Add picker", async () => {
        server.use(
            ...createSprintPlanningHandlers({
                sprints: [sprintFiveFixture],
                teams: teamFixtures,
                capacities: capacityFixtures,
            })
        );
        renderSprintPlanning(<SprintPlanning />);
        await openOverview();

        const backlog = await screen.findByRole("region", { name: "Product Backlog" });
        fireEvent.click(await within(backlog).findByRole("button", { name: "Add teams to Implement login" }));
        const integrationSearch = screen.getByRole("searchbox", { name: "Search teams" });
        fireEvent.change(integrationSearch, { target: { value: "Integration" } });
        const integrationCheckbox = screen.getByRole("checkbox", { name: "Integration" });
        expect(integrationCheckbox).toBeInTheDocument();
        fireEvent.click(integrationCheckbox);
        fireEvent.click(screen.getByRole("button", { name: "Save" }));
        expect(await screen.findByRole("status"))
            .toHaveTextContent("Team assignments updated.");

        const card = within(backlog).getByText("Implement login").closest("article");
        if (!card) throw new Error("Backlog ticket card was not rendered.");
        const dataTransfer = createDataTransfer();
        fireEvent.dragStart(card, { dataTransfer });
        const sprintColumn = screen.getByRole("region", { name: "Sprint 5" });
        fireEvent.drop(sprintColumn, { dataTransfer });
        await within(sprintColumn).findByText("Implement login");
        fireEvent.click(within(sprintColumn).getByRole("button", { name: /Sprint 5/ }));
        const sprintBacklog = await screen.findByRole("region", { name: "Sprint Backlog" });
        const sprintCard = within(sprintBacklog).getByText("Implement login").closest("article");
        expect(sprintCard).toHaveTextContent("Platform");
        expect(sprintCard).toHaveTextContent("Integration");
    });

    it("filters sprint tickets, removes backlog search, and searches the Teams panel", async () => {
        server.use(
            ...createSprintPlanningHandlers({
                sprints: [sprintFiveFixture],
                teams: teamFixtures,
                capacities: capacityFixtures,
                tickets: [
                    { ...backlogTickets[0], sprint: sprintFiveFixture.id, teams: [1] },
                    { ...backlogTickets[1], sprint: sprintFiveFixture.id, teams: [2] },
                ],
            })
        );
        renderSprintPlanning(<SprintPlanning />);

        const backlog = await openSprintDetails();
        await within(backlog).findByText("Implement login");
        fireEvent.click(within(backlog).getByRole("button", { name: "Filters" }));
        const filters = screen.getByRole("dialog", { name: "Filter sprint backlog" });
        openFilterDropdown(filters, "Team");
        fireEvent.click(within(filters).getByRole("checkbox", { name: "Integration" }));
        openFilterDropdown(filters, "Ticket type");
        fireEvent.click(within(filters).getByRole("checkbox", { name: "Task" }));
        openFilterDropdown(filters, "Estimate points");
        setPoints(filters, "3", "3");
        openFilterDropdown(filters, "Status");
        fireEvent.click(within(filters).getByRole("checkbox", { name: "In progress" }));
        openFilterDropdown(filters, "Priority");
        fireEvent.click(within(filters).getByRole("checkbox", { name: "Medium" }));
        fireEvent.click(within(filters).getByRole("button", { name: "Apply" }));
        expect(within(backlog).getByRole("button", { name: "Filters" }))
            .toHaveAttribute("title", "5 filters applied");

        expect(within(backlog).getByText("Set up CI pipeline")).toBeInTheDocument();
        await waitFor(() => {
            expect(within(backlog).queryByText("Implement login"))
                .not.toBeInTheDocument();
        });
        expect(within(backlog).queryByRole("textbox", { name: "Search sprint tickets" }))
            .not.toBeInTheDocument();

        const teamsPanel = screen.getByRole("region", { name: "Teams" });
        fireEvent.change(within(teamsPanel).getByRole("textbox", { name: "Search teams" }), {
            target: { value: "Integration" },
        });
        expect(within(teamsPanel).getByText("Integration")).toBeInTheDocument();
        expect(within(teamsPanel).queryByText("Platform")).not.toBeInTheDocument();
    });

    it("matches sprint backlog tickets against multiple selected statuses", async () => {
        const tickets = [
            {
                ...backlogTickets[0],
                id: 21,
                title: "Waiting for QA ticket",
                status: "WAITING_FOR_QA",
                sprint: sprintFiveFixture.id,
            },
            {
                ...backlogTickets[1],
                id: 22,
                title: "In QA ticket",
                status: "IN_QA",
                sprint: sprintFiveFixture.id,
            },
            {
                ...backlogTickets[0],
                id: 23,
                title: "To do ticket",
                status: "TODO",
                sprint: sprintFiveFixture.id,
            },
        ];
        server.use(
            ...createSprintPlanningHandlers({
                sprints: [sprintFiveFixture],
                tickets,
            })
        );
        renderSprintPlanning(<SprintPlanning />);

        const backlog = await openSprintDetails();
        await within(backlog).findByText("Waiting for QA ticket");
        fireEvent.click(within(backlog).getByRole("button", { name: "Filters" }));
        const filters = screen.getByRole("dialog", { name: "Filter sprint backlog" });
        openFilterDropdown(filters, "Status");
        fireEvent.click(within(filters).getByRole("checkbox", { name: "Waiting for QA" }));
        fireEvent.click(within(filters).getByRole("checkbox", { name: "In QA" }));
        fireEvent.click(within(filters).getByRole("button", { name: "Apply" }));

        expect(within(backlog).getByText("Waiting for QA ticket")).toBeInTheDocument();
        expect(within(backlog).getByText("In QA ticket")).toBeInTheDocument();
        await waitFor(() => {
            expect(within(backlog).queryByText("To do ticket"))
                .not.toBeInTheDocument();
        });
    });

    it("allows changing sprint filters after the current filter returns no tickets", async () => {
        server.use(
            ...createSprintPlanningHandlers({
                sprints: [sprintFiveFixture],
                teams: teamFixtures,
                capacities: capacityFixtures,
                tickets: [
                    { ...backlogTickets[0], sprint: sprintFiveFixture.id, teams: [1] },
                    { ...backlogTickets[1], sprint: sprintFiveFixture.id, teams: [2] },
                ],
            })
        );
        renderSprintPlanning(<SprintPlanning />);

        const backlog = await openSprintDetails();
        await within(backlog).findByText("Implement login");
        fireEvent.click(within(backlog).getByRole("button", { name: "Filters" }));
        let filters = screen.getByRole("dialog", { name: "Filter sprint backlog" });
        openFilterDropdown(filters, "Ticket type");
        fireEvent.click(within(filters).getByRole("checkbox", { name: "Epic" }));
        fireEvent.click(within(filters).getByRole("button", { name: "Apply" }));
        expect(await within(backlog).findByText("No sprint tickets match the selected filters."))
            .toBeInTheDocument();

        fireEvent.click(within(backlog).getByRole("button", { name: "Filters" }));
        filters = screen.getByRole("dialog", { name: "Filter sprint backlog" });
        openFilterDropdown(filters, "Ticket type");
        fireEvent.click(within(filters).getByRole("checkbox", { name: "Epic" }));
        fireEvent.click(within(filters).getByRole("checkbox", { name: "Task" }));
        fireEvent.click(within(filters).getByRole("button", { name: "Apply" }));

        expect(await within(backlog).findByText("Set up CI pipeline")).toBeInTheDocument();
    });

    it("allows tickets to remain unassigned when saved or added to a sprint", async () => {
        server.use(
            ...createSprintPlanningHandlers({
                sprints: [sprintFiveFixture],
                teams: teamFixtures,
                tickets: [{ ...backlogTickets[0], teams: [] }],
            })
        );
        renderSprintPlanning(<SprintPlanning />);
        await openOverview();

        const backlog = await screen.findByRole("region", { name: "Product Backlog" });
        fireEvent.click(await within(backlog).findByRole("button", { name: "Add teams to Implement login" }));
        expect(screen.getByText(/Team assignment is optional/)).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Save" }));
        expect(await screen.findByRole("status")).toHaveTextContent("Team assignments updated.");
        expect(within(backlog).getByText("Unassigned")).toBeInTheDocument();

        const card = within(backlog).getByText("Implement login").closest("article");
        if (!card) throw new Error("Unassigned backlog ticket was not rendered.");
        const dataTransfer = createDataTransfer();
        fireEvent.dragStart(card, { dataTransfer });
        const sprintColumn = screen.getByRole("region", { name: "Sprint 5" });
        fireEvent.drop(sprintColumn, { dataTransfer });
        expect(await within(sprintColumn).findByText("Unassigned")).toBeInTheDocument();
        expect(await screen.findByRole("status")).toHaveTextContent("Ticket added to sprint.");
    });

    it("filters backlog tickets by type, estimate points, and search text", async () => {
        const unestimatedStory = {
            ...backlogTickets[0],
            id: 3,
            title: "Unestimated story",
            estimate_points: null,
        };
        server.use(...createSprintPlanningHandlers({
            tickets: [...backlogTickets, unestimatedStory],
        }));
        renderSprintPlanning(<SprintPlanning />);
        await openOverview();

        const backlog = await screen.findByRole("region", { name: "Product Backlog" });
        // Wait for the tickets to load before filtering them.
        await within(backlog).findByText("Unestimated story");
        fireEvent.click(within(backlog).getByRole("button", { name: "Filters" }));
        const filterDialog = screen.getByRole("dialog");
        openFilterDropdown(filterDialog, "Ticket type");
        fireEvent.click(within(filterDialog).getByRole("checkbox", { name: "Story" }));

        openFilterDropdown(filterDialog, "Estimate points");
        setPoints(filterDialog, "5", "5");
        fireEvent.click(within(filterDialog).getByRole("button", { name: "Apply" }));

        expect(within(backlog).getByRole("button", { name: "Filters" }))
            .toHaveAttribute("title", "2 filters applied");
        expect(within(backlog).getByText("Implement login")).toBeInTheDocument();
        await waitFor(() => {
            expect(within(backlog).queryByText("Set up CI pipeline")).not.toBeInTheDocument();
        });
        fireEvent.click(within(backlog).getByRole("button", { name: "Filters" }));
        const revisedFilters = screen.getByRole("dialog", { name: "Filter backlog" });
        openFilterDropdown(revisedFilters, "Estimate points");
        setPoints(revisedFilters, "", "");
        fireEvent.click(within(revisedFilters).getByRole("checkbox", { name: "Not estimated" }));
        fireEvent.click(within(revisedFilters).getByRole("button", { name: "Apply" }));
        // Wait for the API-filtered backlog to display the unestimated ticket.
        expect(await within(backlog).findByText("Unestimated story"))
            .toBeInTheDocument();

        await waitFor(() => {
            expect(within(backlog).queryByText("Implement login"))
                .not.toBeInTheDocument();
        });

        fireEvent.change(within(backlog).getByRole("textbox", { name: "Search backlog" }), {
            target: { value: "not found" },
        });
        // Wait for the debounced API search to return an empty result.
        expect(await within(backlog).findByText("No backlog tickets match these filters.")).toBeInTheDocument();
    });

    it("filters overview backlog tickets by priority", async () => {
        const lowPriorityTicket = {
            ...backlogTickets[0],
            id: 3,
            title: "Low priority ticket",
            priority_level: "LOW" as const,
        };
        server.use(
            ...createSprintPlanningHandlers({
                sprints: [sprintFiveFixture],
                tickets: [...backlogTickets, lowPriorityTicket],
            })
        );
        renderSprintPlanning(<SprintPlanning />);
        await openOverview();

        const backlog = await screen.findByRole("region", { name: "Product Backlog" });
        // Wait for the tickets to load before filtering them.
        await within(backlog).findByText("Low priority ticket");
        fireEvent.click(within(backlog).getByRole("button", { name: "Filters" }));
        const filters = screen.getByRole("dialog", { name: "Filter backlog" });
        openFilterDropdown(filters, "Priority");
        fireEvent.click(within(filters).getByRole("checkbox", { name: "Low" }));
        fireEvent.click(within(filters).getByRole("button", { name: "Apply" }));

        expect(within(backlog).getByRole("button", { name: "Filters" }))
            .toHaveAttribute("title", "1 filters applied");
        expect(within(backlog).getByText("Low priority ticket")).toBeInTheDocument();
        await waitFor(() => {
            expect(within(backlog).queryByText("Implement login")).not.toBeInTheDocument();
            expect(within(backlog).queryByText("Set up CI pipeline")).not.toBeInTheDocument();
        });
        fireEvent.click(within(backlog).getByRole("button", { name: "Filters" }));
        const clearFilters = screen.getByRole("dialog", { name: "Filter backlog" });
        fireEvent.click(within(clearFilters).getByRole("button", { name: "Clear" }));
        fireEvent.click(within(clearFilters).getByRole("button", { name: "Apply" }));
        // Clearing the filter triggers another API request.
        // Wait until the complete backlog is displayed again.
        expect(await within(backlog).findByText("Implement login"))
            .toBeInTheDocument();

        expect(await within(backlog).findByText("Set up CI pipeline"))
            .toBeInTheDocument();
    });

    it("matches overview backlog tickets against multiple selected statuses", async () => {
        const tickets = [
            {
                ...backlogTickets[0],
                id: 21,
                title: "Waiting for QA ticket",
                status: "WAITING_FOR_QA",
            },
            {
                ...backlogTickets[1],
                id: 22,
                title: "In QA ticket",
                status: "IN_QA",
            },
            {
                ...backlogTickets[0],
                id: 23,
                title: "To do ticket",
                status: "TODO",
            },
        ];
        server.use(
            ...createSprintPlanningHandlers({
                sprints: [sprintFiveFixture],
                tickets,
            })
        );
        renderSprintPlanning(<SprintPlanning />);
        await openOverview();

        const backlog = await screen.findByRole("region", { name: "Product Backlog" });
        // Wait for the tickets to load before filtering them.
        await within(backlog).findByText("To do ticket");
        fireEvent.click(within(backlog).getByRole("button", { name: "Filters" }));
        const filters = screen.getByRole("dialog", { name: "Filter backlog" });
        openFilterDropdown(filters, "Status");
        fireEvent.click(within(filters).getByRole("checkbox", { name: "Waiting for QA" }));
        fireEvent.click(within(filters).getByRole("checkbox", { name: "In QA" }));
        fireEvent.click(within(filters).getByRole("button", { name: "Apply" }));

        expect(within(backlog).getByText("Waiting for QA ticket")).toBeInTheDocument();
        expect(within(backlog).getByText("In QA ticket")).toBeInTheDocument();
        await waitFor(() => {
            expect(within(backlog).queryByText("To do ticket")).not.toBeInTheDocument();
        });
    });

    it("closes the backlog filters when clicking outside the popover", async () => {
        renderSprintPlanning(<SprintPlanning />);
        await openOverview();

        const backlog = await screen.findByRole("region", { name: "Product Backlog" });
        fireEvent.click(within(backlog).getByRole("button", { name: "Filters" }));
        const filterDialog = screen.getByRole("dialog", { name: "Filter backlog" });
        expect(backlog).not.toContainElement(filterDialog);
        expect(filterDialog.parentElement).toBe(document.body);
        expect(within(filterDialog).getByRole("button", {
            name: /^Ticket type/,
        })).toBeInTheDocument();

        openFilterDropdown(filterDialog, "Ticket type");
        fireEvent.pointerDown(within(filterDialog).getByRole("checkbox", { name: "Epic" }));
        expect(filterDialog).toBeInTheDocument();

        fireEvent.pointerDown(screen.getByRole("heading", { name: "Sprint Planning Overview" }));
        expect(screen.queryByRole("dialog", { name: "Filter backlog" })).not.toBeInTheDocument();
    });

    // The Filters window works the same in the overview and inside a sprint.
    describe.each(["overview", "sprint"] as const)("Filters window in the %s", (place) => {
        const isSprint = place === "sprint";
        const allTitles = ["Three points", "Five points", "Eight points", "No points"];
        let backlog: HTMLElement;
        let requests: URLSearchParams[] = [];

        const filtersButton = () => within(backlog).getByRole("button", { name: "Filters" });
        const openFilters = () => {
            fireEvent.click(filtersButton());
            return screen.getByRole("dialog");
        };
        const clickIn = (dialog: HTMLElement, name: string) =>
            fireEvent.click(within(dialog).getByRole("button", { name }));
        const check = (dialog: HTMLElement, name: string) =>
            fireEvent.click(within(dialog).getByRole("checkbox", { name }));
        const shownTitles = () =>
            allTitles.filter((title) => within(backlog).queryByText(title) !== null);
        // Longer than the delay before the tickets are requested.
        const expectNothingRequested = async () => {
            await delay(400);
            expect(requests).toHaveLength(0);
            expect(shownTitles()).toEqual(allTitles);
        };

        beforeEach(async () => {
            const sprint = isSprint ? sprintFiveFixture.id : null;
            server.use(...createSprintPlanningHandlers({
                sprints: [sprintFiveFixture],
                teams: teamFixtures,
                tickets: [3, 5, 8, null].map((estimate_points, index) => ({
                    ...backlogTickets[0],
                    id: index + 1,
                    title: allTitles[index],
                    estimate_points,
                    sprint,
                })),
            }));
            // Opened directly: from the overview, the sprint is loaded twice and
            // the second time could still be running during the test.
            renderSprintPlanning(<SprintPlanning initialSprintId={isSprint ? sprintFiveFixture.id : null} />);
            if (isSprint) {
                backlog = await screen.findByRole("region", { name: "Sprint Backlog" });
            } else {
                await openOverview();
                backlog = screen.getByRole("region", { name: "Product Backlog" });
            }
            await waitFor(() => {
                expect(document.querySelector(".page-loading")).toBeNull();
                expect(shownTitles()).toEqual(allTitles);
            });

            requests = [];
            server.use(http.get(API_ENDPOINTS.TICKETS, ({ request }) => {
                requests.push(new URL(request.url).searchParams);
            }));
        });

        it.each([
            { name: "min only", min: "5", max: "", label: "From 5 pts", titles: ["Five points", "Eight points"] },
            { name: "max only", min: "", max: "5", label: "Up to 5 pts", titles: ["Three points", "Five points"] },
            { name: "min and max", min: "3", max: "5", label: "3–5 pts", titles: ["Three points", "Five points"] },
            { name: "equal min and max", min: "5", max: "5", label: "5 pts", titles: ["Five points"] },
            { name: "only digits", min: "a03", max: "-5.", label: "3–5 pts", titles: ["Three points", "Five points"] },
            { name: "Not estimated", min: "", max: "", notEstimated: true, label: "Not estimated", titles: ["No points"] },
            {
                name: "a range with Not estimated", min: "3", max: "5", notEstimated: true,
                label: "3–5 pts, Not estimated", titles: ["Three points", "Five points", "No points"], count: 2,
            },
        ])("filters by estimate: $name", async ({ min, max, notEstimated, label, titles, count = 1 }) => {
            const dialog = openFilters();
            expect(within(dialog).getByText("All estimates")).toBeInTheDocument();
            openFilterDropdown(dialog, "Estimate points");
            setPoints(dialog, min, max);
            if (notEstimated) check(dialog, "Not estimated");
            openFilterDropdown(dialog, "Estimate points");
            expect(within(dialog).getByText(label)).toBeInTheDocument();
            clickIn(dialog, "Apply");

            await waitFor(() => expect(shownTitles()).toEqual(titles));
            // The second request is only for "Not estimated" with a range.
            expect(requests).toHaveLength(count);
            expect(filtersButton()).toHaveAttribute("title", `${count} filters applied`);
        });

        describe("slider", () => {
            const openSlider = () => {
                const dialog = openFilters();
                openFilterDropdown(dialog, "Estimate points");
                return {
                    dialog,
                    minField: within(dialog).getByRole("textbox", { name: "Min" }),
                    maxField: within(dialog).getByRole("textbox", { name: "Max" }),
                    minHandle: within(dialog).getByRole("slider", { name: "Min points" }),
                    maxHandle: within(dialog).getByRole("slider", { name: "Max points" }),
                };
            };
            const change = (element: HTMLElement, value: string) =>
                fireEvent.change(element, { target: { value } });

            it("updates the field of the moved handle", async () => {
                const { dialog, minField, maxField, minHandle, maxHandle } = openSlider();
                // Without limits, from 0 to the highest estimate.
                expect(minField).toHaveValue("0");
                expect(maxField).toHaveValue("8");
                expect(minHandle).toHaveValue("0");
                expect(maxHandle).toHaveValue("8");
                expect(maxHandle).toHaveAttribute("max", "8");

                change(minHandle, "4");
                expect(minField).toHaveValue("4");
                expect(maxField).toHaveValue("8");
                change(maxHandle, "6");
                expect(minField).toHaveValue("4");
                expect(maxField).toHaveValue("6");

                clickIn(dialog, "Apply");
                await waitFor(() => expect(shownTitles()).toEqual(["Five points"]));
                expect(requests).toHaveLength(1);
                expect(requests[0].get("points_min")).toBe("4");
                expect(requests[0].get("points_max")).toBe("6");
            });

            it("moves the handle while typing", () => {
                const { minField, maxField, minHandle, maxHandle } = openSlider();
                change(minField, "3");
                change(maxField, "5");
                expect(minHandle).toHaveValue("3");
                expect(maxHandle).toHaveValue("5");

                // Higher than the highest estimate: the handle stays at the end.
                change(maxField, "13");
                expect(maxField).toHaveValue("13");
                expect(maxHandle).toHaveValue("8");
            });

            it("shows the end value when an empty field loses focus", () => {
                const { minField, maxField, minHandle, maxHandle } = openSlider();
                change(minField, "3");
                change(maxField, "5");
                change(minField, "");
                expect(minField).toHaveValue("");
                expect(minHandle).toHaveValue("0");
                fireEvent.blur(minField);
                expect(minField).toHaveValue("0");

                change(maxField, "");
                expect(maxField).toHaveValue("");
                expect(maxHandle).toHaveValue("8");
                fireEvent.blur(maxField);
                expect(maxField).toHaveValue("8");
            });

            it("doesn't let the handles cross", () => {
                const { dialog, minField, maxField, minHandle, maxHandle } = openSlider();
                change(maxHandle, "5");
                change(minHandle, "7");
                expect(minHandle).toHaveValue("5");
                expect(minField).toHaveValue("5");
                change(maxHandle, "2");
                expect(maxHandle).toHaveValue("5");
                expect(maxField).toHaveValue("5");
                expect(within(dialog).getByRole("button", { name: "Apply" })).toBeEnabled();

                // Both at the right end: Min is on top and can be moved back.
                change(maxHandle, "8");
                change(minHandle, "8");
                expect(minHandle).toHaveClass(filterStyles.topHandle);
                change(minHandle, "6");
                expect(minField).toHaveValue("6");
                expect(minHandle).not.toHaveClass(filterStyles.topHandle);
            });

            it.each(["8", "13"])("sends no points filter for the full range (max %s)", async (max) => {
                const { dialog, minField, maxField, minHandle, maxHandle } = openSlider();
                change(minHandle, "3");
                change(minHandle, "0");
                change(maxHandle, "5");
                change(maxField, max);
                expect(within(dialog).getByText("All estimates")).toBeInTheDocument();
                expect(minField).toHaveValue("0");
                // Another filter, so there is a request to look at.
                openFilterDropdown(dialog, "Ticket type");
                check(dialog, "Story");
                clickIn(dialog, "Apply");

                expect(filtersButton()).toHaveAttribute("title", "1 filters applied");
                await waitFor(() => expect(requests).toHaveLength(1));
                expect(requests[0].has("points_min")).toBe(false);
                expect(requests[0].has("points_max")).toBe(false);
                // Tickets without an estimate aren't hidden either.
                expect(shownTitles()).toEqual(allTitles);
            });
        });

        it("disables Apply while min is higher than max", () => {
            const message = "Min can't be higher than max.";
            const dialog = openFilters();
            openFilterDropdown(dialog, "Estimate points");
            // Compared as numbers, not as text.
            setPoints(dialog, "8", "13");
            expect(within(dialog).getByRole("button", { name: "Apply" })).toBeEnabled();

            setPoints(dialog, "8", "3");
            expect(within(dialog).getByText(message)).toBeInTheDocument();
            expect(within(dialog).getByRole("button", { name: "Apply" })).toBeDisabled();
            // The reason stays visible when the dropdown is closed.
            openFilterDropdown(dialog, "Estimate points");
            expect(within(dialog).getByText(message)).toBeInTheDocument();

            clickIn(dialog, "Clear");
            expect(within(dialog).queryByText(message)).not.toBeInTheDocument();
            expect(within(dialog).getByRole("button", { name: "Apply" })).toBeEnabled();
        });

        it("changes nothing before Apply, then everything with one request", async () => {
            const dialog = openFilters();
            if (isSprint) {
                openFilterDropdown(dialog, "Team");
                check(dialog, "Platform");
            }
            openFilterDropdown(dialog, "Ticket type");
            check(dialog, "Story");
            openFilterDropdown(dialog, "Estimate points");
            setPoints(dialog, "5", "");
            await expectNothingRequested();
            expect(filtersButton()).toHaveAttribute("title", "Filter backlog");

            clickIn(dialog, "Apply");
            expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
            expect(filtersButton()).toHaveAttribute("title", `${isSprint ? 3 : 2} filters applied`);
            await waitFor(() => expect(shownTitles()).toEqual(["Five points", "Eight points"]));
            expect(requests).toHaveLength(1);
            expect(requests[0].get("type")).toBe("STORY");
            expect(requests[0].get("points_min")).toBe("5");
            expect(requests[0].get("points_max")).toBeNull();
            expect(requests[0].get("team")).toBe(isSprint ? "1" : null);
        });

        it.each([
            { name: "clicking outside", close: () => fireEvent.pointerDown(document.body) },
            { name: "Escape", close: () => fireEvent.keyDown(document.body, { key: "Escape" }) },
            { name: "the Filters button", close: () => fireEvent.click(filtersButton()) },
        ])("keeps the old filters after closing with $name", async ({ close }) => {
            let dialog = openFilters();
            openFilterDropdown(dialog, "Estimate points");
            setPoints(dialog, "3", "");
            clickIn(dialog, "Apply");
            const applied = ["Three points", "Five points", "Eight points"];
            await waitFor(() => expect(shownTitles()).toEqual(applied));
            requests = [];

            dialog = openFilters();
            clickIn(dialog, "Clear");
            openFilterDropdown(dialog, "Priority");
            check(dialog, "Low");
            close();
            expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
            await delay(400);
            expect(requests).toHaveLength(0);
            expect(shownTitles()).toEqual(applied);
            expect(filtersButton()).toHaveAttribute("title", "1 filters applied");

            dialog = openFilters();
            expect(within(dialog).getByText("From 3 pts")).toBeInTheDocument();
            expect(within(dialog).getByText("All priorities")).toBeInTheDocument();
        });

        it("clears the filters only after Apply", async () => {
            let dialog = openFilters();
            if (isSprint) {
                openFilterDropdown(dialog, "Team");
                check(dialog, "Platform");
            }
            openFilterDropdown(dialog, "Estimate points");
            setPoints(dialog, "", "3");
            clickIn(dialog, "Apply");
            await waitFor(() => expect(shownTitles()).toEqual(["Three points"]));
            requests = [];

            dialog = openFilters();
            clickIn(dialog, "Clear");
            expect(within(dialog).getByText("All estimates")).toBeInTheDocument();
            if (isSprint) expect(within(dialog).getByText("All teams")).toBeInTheDocument();
            await delay(400);
            expect(requests).toHaveLength(0);
            expect(shownTitles()).toEqual(["Three points"]);
            expect(filtersButton()).toHaveAttribute("title", `${isSprint ? 2 : 1} filters applied`);

            clickIn(dialog, "Apply");
            await waitFor(() => expect(shownTitles()).toEqual(allTitles));
            expect(filtersButton()).toHaveAttribute("title", "Filter backlog");
        });

        describe("loading spinner", () => {
            // Each filter request waits until the test answers it.
            let answers: Array<(response?: Response) => void> = [];
            const spinner = () => screen.queryByText("Loading backlog tickets...");
            const applyMin = (min: string) => {
                const dialog = openFilters();
                openFilterDropdown(dialog, "Estimate points");
                setPoints(dialog, min, "");
                clickIn(dialog, "Apply");
            };
            const waitForRequests = (count: number) =>
                waitFor(() => expect(answers).toHaveLength(count));

            beforeEach(() => {
                answers = [];
                server.use(http.get(API_ENDPOINTS.TICKETS, ({ request }) => {
                    if (!new URL(request.url).searchParams.has("sprint")) return;
                    return new Promise<Response | undefined>((resolve) => {
                        answers.push(resolve);
                    });
                }));
            });

            it("shows while the filtered tickets load", async () => {
                applyMin("5");
                // Not during the wait before the request.
                expect(spinner()).not.toBeInTheDocument();
                await waitForRequests(1);
                expect(spinner()).toBeInTheDocument();
                expect(screen.queryByText("Loading sprint planning...")).not.toBeInTheDocument();
                // In the box with the tickets. The CSS hides the element right
                // after the spinner, which has to be the list with the old tickets.
                expect(backlog).toContainElement(spinner());
                const spinnerBox = spinner()!.closest(`.${spinnerStyles.inBox}`);
                expect(spinnerBox).not.toBeNull();
                const list = spinnerBox!.nextElementSibling as HTMLElement;
                allTitles.forEach((title) =>
                    expect(within(list).getByText(title)).toBeInTheDocument()
                );

                answers[0]();
                await waitFor(() => expect(spinner()).not.toBeInTheDocument());
                expect(shownTitles()).toEqual(["Five points", "Eight points"]);
            });

            it("disappears when the request fails", async () => {
                applyMin("5");
                await waitForRequests(1);
                expect(spinner()).toBeInTheDocument();

                answers[0](HttpResponse.json({ detail: "Filtering failed." }, { status: 500 }));
                expect(await screen.findByRole("alert")).toBeInTheDocument();
                await waitFor(() => expect(spinner()).not.toBeInTheDocument());
            });

            it("isn't turned off by an older request", async () => {
                applyMin("5");
                await waitForRequests(1);
                applyMin("8");
                await waitForRequests(2);
                answers[0]();
                await delay(100);
                expect(spinner()).toBeInTheDocument();
                expect(shownTitles()).toEqual(allTitles);

                answers[1]();
                await waitFor(() => expect(spinner()).not.toBeInTheDocument());
                expect(shownTitles()).toEqual(["Eight points"]);
            });

            it("disappears when the filters are cleared during a request", async () => {
                applyMin("5");
                await waitForRequests(1);
                expect(spinner()).toBeInTheDocument();

                const dialog = openFilters();
                clickIn(dialog, "Clear");
                clickIn(dialog, "Apply");
                expect(spinner()).not.toBeInTheDocument();
                answers[0]();
                // Longer than the wait. The overview loads all its tickets again.
                await delay(400);
                expect(answers).toHaveLength(isSprint ? 1 : 2);
                answers[1]?.();
                await waitFor(() => expect(spinner()).not.toBeInTheDocument());
                expect(shownTitles()).toEqual(allTitles);
            });

            it.runIf(isSprint)("disappears when going back to the overview during a request", async () => {
                applyMin("5");
                await waitForRequests(1);
                expect(spinner()).toBeInTheDocument();

                fireEvent.click(screen.getByRole("button", { name: /Back to Planning Overview/ }));
                expect(spinner()).not.toBeInTheDocument();
                // The first load of the overview has its own spinner.
                await waitForRequests(2);
                expect(spinner()).not.toBeInTheDocument();
                answers.forEach((answer) => answer());
                await openOverview();
                await delay(100);
                expect(spinner()).not.toBeInTheDocument();
            });

            it.runIf(!isSprint)("shows for the search, but not when the same tickets are loaded again", async () => {
                fireEvent.change(within(backlog).getByRole("textbox", { name: "Search backlog" }), {
                    target: { value: "points" },
                });
                await waitForRequests(1);
                expect(spinner()).toBeInTheDocument();
                answers[0]();
                await waitFor(() => expect(spinner()).not.toBeInTheDocument());

                // Moving a ticket loads the backlog again, with the same filters.
                const dataTransfer = createDataTransfer();
                const card = within(backlog).getByText("Three points").closest("article")!;
                fireEvent.dragStart(card, { dataTransfer });
                fireEvent.drop(screen.getByRole("region", { name: "Sprint 5" }), { dataTransfer });
                await waitForRequests(2);
                expect(spinner()).not.toBeInTheDocument();
                answers[1]();
            });
        });
    });

    it("keeps the backlog filters next to the sidebar, not over it (S5-U7)", async () => {
        renderSprintPlanning(<SprintPlanning />);
        await openOverview();

        // The page starts at 264px (after the sidebar) and the filter button
        // ends at 451px, so a 280px wide popover would start at 171px.
        const rects = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect")
            .mockImplementation(function (this: HTMLElement) {
                return this.tagName === "MAIN"
                    ? new DOMRect(264, 32, 764, 600)
                    : new DOMRect(368, 123, 83, 36);
            });
        try {
            const backlog = screen.getByRole("region", { name: "Product Backlog" });
            fireEvent.click(within(backlog).getByRole("button", { name: "Filters" }));

            expect(screen.getByRole("dialog", { name: "Filter backlog" }))
                .toHaveStyle({ left: "264px", width: "280px" });
        } finally {
            rects.mockRestore();
        }
    });

    it("blocks ticket moves when planning is closed", async () => {
        server.use(
            ...createSprintPlanningHandlers({
                sprints: [sprintFiveFixture],
                teams: teamFixtures,
                capacities: capacityFixtures,
                tickets: [{ ...backlogTickets[0], sprint: sprintFiveFixture.id, teams: [1] }],
            })
        );
        renderSprintPlanning(<SprintPlanning />);

        await openSprintDetails();
        expect(screen.getByText("Planning", { exact: true })).toBeInTheDocument();
        fireEvent.click(await screen.findByRole("button", { name: "Close Planning" }));
        expect(await screen.findByText("Planning Closed")).toBeInTheDocument();
        expect(await screen.findByRole("button", { name: "Add teams to Implement login" }))
            .toBeDisabled();
        await openOverview();

        const sprintColumn = screen.getByRole("region", { name: "Sprint 5" });
        expect(within(sprintColumn).getByText("Active")).toBeInTheDocument();
        expect(within(sprintColumn).getByText("Planning Closed")).toBeInTheDocument();
        const ticketCard = within(sprintColumn).getByText("Implement login").closest("article");
        if (!ticketCard) throw new Error("Sprint ticket card was not rendered.");
        const dataTransfer = createDataTransfer();
        fireEvent.dragStart(ticketCard, { dataTransfer });
        fireEvent.drop(screen.getByRole("region", { name: "Product Backlog" }), { dataTransfer });

        expect(await screen.findByRole("alert"))
            .toHaveTextContent("Open planning before moving tickets to or from this sprint.");
        expect(within(sprintColumn).getByText("Implement login")).toBeInTheDocument();
    });

    it("shows the load while planning is open and the progress once it is closed", async () => {
        server.use(
            ...createSprintPlanningHandlers({
                sprints: [sprintFiveFixture],
                teams: teamFixtures,
                capacities: capacityFixtures,
                tickets: [{ ...backlogTickets[0], sprint: sprintFiveFixture.id, teams: [1] }],
            })
        );
        renderSprintPlanning(<SprintPlanning />);
        await openSprintDetails();

        // planning open: only the load
        expect(await screen.findByText("Planned/Capacity")).toBeInTheDocument();
        expect(screen.getAllByText("Assigned Load").length).toBeGreaterThan(0);
        expect(screen.queryByText("Done/Planned")).not.toBeInTheDocument();
        expect(screen.queryByText("Progress", { exact: true })).not.toBeInTheDocument();

        fireEvent.click(await screen.findByRole("button", { name: "Close Planning" }));
        await screen.findByText("Planning Closed");

        // planning closed: only the progress
        expect(screen.getByText("Done/Planned")).toBeInTheDocument();
        expect(screen.getAllByText("Progress", { exact: true }).length).toBeGreaterThan(0);
        expect(screen.queryByText("Planned/Capacity")).not.toBeInTheDocument();
        expect(screen.queryByText("Assigned Load")).not.toBeInTheDocument();
    });

    it("shows a single planning status for sprints that have not started", async () => {
        server.use(
            ...createSprintPlanningHandlers({
                sprints: [{ ...sprintFiveFixture, status: "Planning" }],
                tickets: [],
            })
        );
        renderSprintPlanning(<SprintPlanning />);

        await openSprintDetails();
        fireEvent.click(await screen.findByRole("button", { name: "Close Planning" }));

        expect(screen.getByText("Planning Closed")).toBeInTheDocument();
        expect(screen.queryByText("Planning", { exact: true })).not.toBeInTheDocument();
    });

    it("shows a single planning chip for an open pre-start sprint in the overview", async () => {
        server.use(
            ...createSprintPlanningHandlers({
                sprints: [{ ...sprintFiveFixture, status: "Planning" }],
                tickets: [],
            })
        );
        renderSprintPlanning(<SprintPlanning />);
        await openOverview();

        const sprintColumn = screen.getByRole("region", { name: "Sprint 5" });
        expect(within(sprintColumn).getByText("Planning", { exact: true })).toBeInTheDocument();
        expect(within(sprintColumn).queryByText("Planning Closed")).not.toBeInTheDocument();
    });

    it("creates, edits, and deletes a sprint", async () => {
        const existingStartDate = addCalendarDays(getTodayDateInputValue(), -14);
        const existingEndDate = getTodayDateInputValue();
        const startDate = addCalendarDays(getTodayDateInputValue(), 5);
        const endDate = addCalendarDays(startDate, 13);

        server.use(
            ...createSprintPlanningHandlers({
                sprints: [{
                    ...sprintFiveFixture,
                    start_date: existingStartDate,
                    end_date: existingEndDate,
                    goal: "Ship the release",
                }],
                teams: teamFixtures,
                capacities: capacityFixtures,
            })
        );
        renderSprintPlanning(<SprintPlanning />);

        await openOverview();
        fireEvent.click(await screen.findByRole("button", { name: "+ New Sprint" }));
        fireEvent.change(screen.getByRole("textbox", { name: /Sprint name/i }), {
            target: { value: "Sprint 6" },
        });
        fireEvent.change(screen.getByLabelText(/^Start date/i), {
            target: { value: startDate },
        });
        fireEvent.change(screen.getByRole("textbox", { name: /Sprint goal/i }), {
            target: { value: "Finish the roadmap" },
        });
        fireEvent.click(screen.getByRole("button", { name: "Create sprint" }));

        expect(await screen.findByRole("region", { name: "Sprint 6" })).toBeInTheDocument();
        expect(await screen.findByRole("status")).toHaveTextContent("Sprint created successfully.");

        const backlog = await screen.findByRole("region", { name: "Product Backlog" });
        const ticketCard = (await within(backlog).findByText("Implement login")).closest("article");
        if (!ticketCard) throw new Error("Backlog ticket card was not rendered.");
        const dataTransfer = createDataTransfer();
        fireEvent.dragStart(ticketCard, { dataTransfer });
        fireEvent.drop(screen.getByRole("region", { name: "Sprint 6" }), { dataTransfer });
        await within(screen.getByRole("region", { name: "Sprint 6" })).findByText("Implement login");
        fireEvent.click(within(screen.getByRole("region", { name: "Sprint 6" }))
            .getByRole("button", { name: /Sprint 6/ }));

        fireEvent.click(screen.getByRole("button", { name: "Sprint options" }));
        fireEvent.click(await screen.findByRole("button", { name: "Edit sprint" }));
        fireEvent.change(screen.getByRole("textbox", { name: /Sprint name/i }), {
            target: { value: "Sprint 6 Updated" },
        });
        fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

        expect(await screen.findByRole("heading", { name: "Sprint 6 Updated" })).toBeInTheDocument();
        expect(await screen.findByRole("status")).toHaveTextContent("Sprint updated successfully.");

        fireEvent.click(screen.getByRole("button", { name: "Sprint options" }));
        fireEvent.click(await screen.findByRole("button", { name: "Delete sprint" }));
        const confirmation = screen.getByRole("dialog");
        expect(
            within(confirmation).getByRole("heading", { name: "Delete Sprint 6 Updated?" })
        ).toBeInTheDocument();
        expect(confirmation).toHaveTextContent(
            `Sprint 6 Updated (${formatSprintDate(startDate)} – ${formatSprintDate(endDate)}) has not started yet.`
        );
        expect(confirmation).toHaveTextContent(
            "Its 1 planned ticket from all teams will go back to the product backlog."
        );
        expect(confirmation).toHaveTextContent("The sprint will be removed for all teams.");
        fireEvent.click(within(confirmation).getByRole("button", { name: "Delete sprint" }));

        // Deleting goes back to the overview, not to another sprint (S5-U8).
        expect(await screen.findByRole("heading", { name: "Sprint Planning Overview" }))
            .toBeInTheDocument();
        expect(screen.queryByRole("region", { name: "Sprint Backlog" })).not.toBeInTheDocument();
        expect(await screen.findByRole("status")).toHaveTextContent("Sprint deleted successfully.");
        expect(screen.getByRole("region", { name: "Sprint 5" })).toBeInTheDocument();
        expect(screen.queryByRole("region", { name: "Sprint 6 Updated" })).not.toBeInTheDocument();
        expect(await within(screen.getByRole("region", { name: "Product Backlog" }))
            .findByText("Implement login")).toBeInTheDocument();
    });

    it("stays on the sprint and shows the error when deleting fails (S5-U8)", async () => {
        server.use(http.delete("/api/sprints/:sprintId/", () =>
            HttpResponse.json({ detail: "The sprint could not be deleted." }, { status: 500 })
        ));
        renderSprintPlanning(<SprintPlanning />);
        await openSprintDetails("Sprint 6");

        fireEvent.click(screen.getByRole("button", { name: "Sprint options" }));
        fireEvent.click(await screen.findByRole("button", { name: "Delete sprint" }));
        const confirmation = screen.getByRole("dialog");
        fireEvent.click(within(confirmation).getByRole("button", { name: "Delete sprint" }));

        expect(await within(confirmation).findByRole("alert"))
            .toHaveTextContent("The sprint could not be deleted.");
        fireEvent.click(within(confirmation).getByRole("button", { name: "Cancel" }));
        expect(screen.getByRole("heading", { name: "Sprint 6" })).toBeInTheDocument();
        expect(screen.getByRole("region", { name: "Sprint Backlog" })).toBeInTheDocument();
        expect(screen.queryByRole("heading", { name: "Sprint Planning Overview" }))
            .not.toBeInTheDocument();
    });

    it("does not offer delete for a sprint that has already started", async () => {
        const startDate = getTodayDateInputValue();
        const endDate = addCalendarDays(startDate, 13);
        server.use(
            ...createSprintPlanningHandlers({
                sprints: [{
                    ...sprintFiveFixture,
                    start_date: startDate,
                    end_date: endDate,
                }],
            })
        );
        renderSprintPlanning(<SprintPlanning />);

        await openSprintDetails();
        expect(await screen.findByRole("heading", { name: "Sprint 5" })).toBeInTheDocument();
        expect(screen.getByText("Active")).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Sprint options" }));
        expect(screen.getByRole("button", { name: "Edit sprint" })).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Delete sprint" })).not.toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Edit sprint" }));
        expect(screen.getByLabelText(/^Start date/i)).toBeDisabled();
    });

    it("does not allow past start dates when creating or editing a sprint", async () => {
        const today = getTodayDateInputValue();
        const pastDate = addCalendarDays(today, -1);
        server.use(
            ...createSprintPlanningHandlers({
                sprints: [{
                    ...sprintFiveFixture,
                    start_date: addCalendarDays(today, 7),
                    end_date: addCalendarDays(today, 20),
                    status: "Planning",
                }],
            })
        );
        renderSprintPlanning(<SprintPlanning />);

        await openOverview();
        fireEvent.click(await screen.findByRole("button", { name: "+ New Sprint" }));
        expect(screen.getByLabelText(/^Start date/i)).toHaveAttribute("min", today);
        fireEvent.change(screen.getByRole("textbox", { name: /Sprint name/i }), {
            target: { value: "Past sprint" },
        });
        fireEvent.change(screen.getByLabelText(/^Start date/i), {
            target: { value: pastDate },
        });
        const createForm = screen.getByRole("heading", { name: "Create sprint" }).closest("form");
        if (!createForm) throw new Error("Create sprint form was not rendered.");
        fireEvent.submit(createForm);
        expect(await screen.findByRole("alert")).toHaveTextContent("Start date must be today or later.");

        fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
        fireEvent.click(screen.getByRole("button", { name: /Sprint 5/ }));
        fireEvent.click(await screen.findByRole("button", { name: "Sprint options" }));
        fireEvent.click(await screen.findByRole("button", { name: "Edit sprint" }));
        expect(screen.getByLabelText(/^Start date/i)).toHaveAttribute("min", today);
        fireEvent.change(screen.getByLabelText(/^Start date/i), {
            target: { value: pastDate },
        });
        const editForm = screen.getByRole("heading", { name: "Edit sprint" }).closest("form");
        if (!editForm) throw new Error("Edit sprint form was not rendered.");
        fireEvent.submit(editForm);
        expect(await screen.findByRole("alert")).toHaveTextContent("Start date must be today or later.");
    });

    it("clears unsaved create form data after closing and reopening", async () => {
        renderSprintPlanning(<SprintPlanning />);

        await openOverview();
        fireEvent.click(await screen.findByRole("button", { name: "+ New Sprint" }));
        fireEvent.change(screen.getByRole("textbox", { name: /Sprint name/i }), {
            target: { value: "Unsaved sprint" },
        });
        fireEvent.change(screen.getByRole("textbox", { name: /Sprint goal/i }), {
            target: { value: "Unsaved goal" },
        });
        fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

        fireEvent.click(screen.getByRole("button", { name: "+ New Sprint" }));
        expect(screen.getByRole("textbox", { name: /Sprint name/i })).toHaveValue("");
        expect(screen.getByRole("textbox", { name: /Sprint goal/i })).toHaveValue("");
    });

    it("shows an error notification when sprint creation fails", async () => {
        server.use(
            http.get(API_ENDPOINTS.SPRINTS, () => HttpResponse.json([])),
            http.post(API_ENDPOINTS.SPRINTS, () =>
                HttpResponse.json({ detail: "Sprint creation failed." }, { status: 500 })
            )
        );
        renderSprintPlanning(<SprintPlanning />);

        fireEvent.click(await screen.findByRole("button", { name: "+ New Sprint" }));
        fireEvent.change(screen.getByRole("textbox", { name: /Sprint name/i }), {
            target: { value: "Sprint that fails" },
        });
        fireEvent.click(screen.getByRole("button", { name: "Create sprint" }));

        const alerts = await screen.findAllByRole("alert");
        expect(alerts).toHaveLength(2);
        expect(alerts[0]).toHaveTextContent("Sprint creation failed.");
    });
});
