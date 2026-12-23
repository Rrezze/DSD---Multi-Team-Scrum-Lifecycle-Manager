
import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from "vitest";

import {
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from "@testing-library/react";

import "@testing-library/jest-dom/vitest";

import { delay, http, HttpResponse } from "msw";

import API_ENDPOINTS from "../../../constants/apiEndPoints";
import { server } from "../../../tests/mocks/server";
import { AuthProvider } from "../../authentication/authContext";
import { saveSessionUser } from "../../authentication/authenticationSession";

import Teams from "../teams";
import { createMembership } from "../teamsApi";
import {
    deletedTeam,
    developerName,
    developerOne,
    developerTwo,
    initialCapacityPoints,
    inactiveDeveloper,
    otherTeam,
    TEST_SPRINT_ID,
    teamOne,
    teamTwo,
    testSprints
} from "./teams.fixtures";
import {
    addTeamForTest,
    createTeamsHandlers,
    resetTeamsApiState,
    setRefinedCapacityForTest,
} from "./teams.handlers";

/* -------------------------------------------------------------------------- */
/* Reusable UI test helpers                                                   */
/* -------------------------------------------------------------------------- */

/**
 * Renders the Teams page and waits for the first team to appear.
 */
async function renderTeams() {
    render(<Teams />, { wrapper: AuthProvider });

    await screen.findByRole("heading", {
        name: teamOne.name,
    });
}

/**
 * Opens the Create Team modal.
 */
async function openCreateTeamModal() {
    fireEvent.click(
        screen.getByRole("button", {
            name: "+ New Team",
        })
    );

    await screen.findByRole("heading", {
        name: "Create Team",
    });
}

/**
 * Selects a developer from the Create Team dropdown.
 */
async function selectDeveloper(
    user: typeof developerOne
) {
    const search = screen.getByLabelText(/Add Members/i);

    fireEvent.focus(search);

    const dropdown = screen.getByRole("group", {
        name: "Available developers",
    });

    fireEvent.click(
        within(dropdown).getByRole("button", {
            name: new RegExp(developerName(user), "i"),
        })
    );
}

/**
 * Answers the "only this sprint or also the following ones?" question.
 */
async function chooseApplyTo(
    answer: "Only this sprint" | "This and following sprints" = "Only this sprint"
) {
    fireEvent.click(
        await screen.findByRole("button", { name: answer })
    );
}

/**
 * Opens the Refine Capacity dialog of the selected team.
 */
async function openRefineCapacityDialog() {
    fireEvent.click(
        screen.getByRole("button", { name: "Refine team capacity" })
    );

    return screen.findByRole("dialog", {
        name: "Refine Team Capacity",
    });
}

/**
 * Records the body of every refined capacity request.
 */
function recordRefineRequests() {
    const requests: unknown[] = [];

    server.events.on("request:start", async ({ request }) => {
        if (request.method === "PUT" && request.url.includes("/capacity/")) {
            requests.push(await request.clone().json());
        }
    });

    return requests;
}

/**
 * Creates a team through the user interface.
 */
async function createTeamThroughUI(
    name: string,
    answer?: Parameters<typeof chooseApplyTo>[0]
) {
    await openCreateTeamModal();

    fireEvent.change(
        screen.getByLabelText(/Team Name/i),
        {
            target: { value: name },
        }
    );

    await selectDeveloper(developerTwo);

    fireEvent.click(
        screen.getByRole("button", {
            name: "Create Team",
        })
    );
    await chooseApplyTo(answer);
}

/**
 * Fills in only the name in Create Team and submits it, so the
 * "only this sprint or also the following ones?" question opens.
 */
async function submitTeamWithoutMembers(name: string) {
    await openCreateTeamModal();
    fireEvent.change(screen.getByLabelText(/Team Name/i), {
        target: { value: name },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create Team" }));

    return screen.findByRole("dialog", { name: `Create ${name}` });
}

/**
 * Records the body of every request that creates a team or a membership.
 */
function recordCreateRequests() {
    const teams: unknown[] = [];
    const memberships: unknown[] = [];

    server.events.on("request:start", async ({ request }) => {
        if (request.method !== "POST") return;
        const path = new URL(request.url).pathname;
        const body = await request.clone().json();
        if (path === API_ENDPOINTS.TEAMS) teams.push(body);
        if (path === "/api/memberships/") memberships.push(body);
    });

    return { teams, memberships };
}

/**
 * Switches the page to another sprint with the sprint picker.
 */
async function switchToSprint(name: string) {
    fireEvent.click(screen.getByRole("combobox", { name: "Select sprint" }));
    fireEvent.click(screen.getByRole("option", { name: new RegExp(name) }));
    await waitFor(() =>
        expect(
            screen.getByRole("combobox", { name: "Select sprint" })
        ).toHaveTextContent(name)
    );
}

/**
 * Opens the Delete Team dialog of the selected team.
 */
function openDeleteTeamDialog() {
    fireEvent.click(screen.getByRole("button", { name: "Team actions" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete team" }));
    return screen.getByRole("dialog");
}

/* -------------------------------------------------------------------------- */
/* Test setup                                                                 */
/* -------------------------------------------------------------------------- */

describe("Teams", () => {
    beforeEach(() => {
        server.resetHandlers();
        sessionStorage.clear();
        saveSessionUser({
            id: 1,
            username: "teams-manager",
            first_name: "Team",
            last_name: "Manager",
            role: "ENGINEERING_MANAGER",
        });

        resetTeamsApiState();
        // Fixed "today" during Sprint 1, so the tests don't depend on the real date.
        vi.setSystemTime(new Date("2026-11-05T12:00:00"));
    });

    afterEach(() => {
        vi.restoreAllMocks();
        vi.useRealTimers();
    });

    it("shows the loading spinner while the teams load", async () => {
        // Slow response, then the usual handler answers.
        server.use(http.get(API_ENDPOINTS.TEAMS, async () => { await delay(600); }));
        render(<Teams />, { wrapper: AuthProvider });

        expect(await screen.findByText("Loading teams...")).toBeInTheDocument();
        await waitFor(() =>
            expect(screen.queryByText("Loading teams...")).not.toBeInTheDocument()
        );
        expect(screen.getByRole("heading", { name: teamOne.name })).toBeInTheDocument();
    });

    /* ---------------------------------------------------------------------- */
    /* Initial loading                                                        */
    /* ---------------------------------------------------------------------- */

    it("loads teams, selects the first team and displays its members and capacity", async () => {
        await renderTeams();

        const newTeamButton = screen.getByRole("button", { name: "+ New Team" });
        const sprintPicker = screen.getByRole("combobox", { name: "Select sprint" });
        expect(screen.queryByText("Sprint", { exact: true })).not.toBeInTheDocument();
        expect(newTeamButton.parentElement?.firstElementChild).toBe(newTeamButton);
        expect(newTeamButton.parentElement?.lastElementChild?.contains(sprintPicker)).toBe(true);

        expect(
            screen.getByText(developerName(developerOne))
        ).toBeInTheDocument();

        expect(
            screen.getByText(`${initialCapacityPoints} PTS`)
        ).toBeInTheDocument();

        expect(
            screen.getAllByText(`${initialCapacityPoints} PTS`)
        ).toHaveLength(1);

        expect(
            screen.queryByText("CAPACITY", { exact: true })
        ).not.toBeInTheDocument();

        expect(
            screen.getByRole("button", {
                name: new RegExp(teamOne.name, "i"),
                pressed: true,
            })
        ).toBeInTheDocument();

        expect(
            screen.getByText("Capacity:")
        ).toBeInTheDocument();
    });

    it("allows developers to view teams without mutation controls", async () => {
        saveSessionUser({
            id: 2,
            username: "teams-developer",
            first_name: "Team",
            last_name: "Developer",
            role: "DEVELOPER",
        });

        await renderTeams();

        expect(screen.getByText("View teams and their members.")).toBeVisible();
        expect(screen.queryByRole("button", { name: "+ New Team" })).toBeNull();
        expect(screen.queryByRole("button", { name: "Team actions" })).toBeNull();
        expect(screen.queryByRole("button", { name: "+ Add Members" })).toBeNull();
        expect(
            screen.queryByRole("button", {
                name: `Remove ${developerName(developerOne)} from ${teamOne.name}`,
            })
        ).toBeNull();

        expect(screen.getByText(developerName(developerOne))).toBeVisible();
        // Developers see "My Team" instead of the developers not in a team.
        expect(screen.queryByText(developerName(developerTwo))).toBeNull();
        expect(screen.queryByRole("heading", { name: "Not in a Team" })).toBeNull();
        expect(
            screen.getByText("You are not in a team in this sprint.")
        ).toBeVisible();
        expect(screen.queryByText("Drop developers here to add to team")).toBeNull();
    });

    it("shows a developer their own team in My Team and the other teams in the list", async () => {
        saveSessionUser({
            id: developerOne.id,
            username: "team-one-developer",
            first_name: "Team",
            last_name: "Developer",
            role: "DEVELOPER",
        });

        render(<Teams />, { wrapper: AuthProvider });

        // The middle column opens the first team that isn't the developer's.
        expect(
            await screen.findByRole("heading", { name: teamTwo.name })
        ).toBeVisible();

        const myTeam = screen.getByRole("region", { name: "My Team" });
        expect(within(myTeam).getByText(teamOne.name)).toBeVisible();
        expect(within(myTeam).getByText(`${initialCapacityPoints} PTS`)).toBeVisible();
        expect(within(myTeam).getByText(developerName(developerOne))).toBeVisible();
        expect(within(myTeam).getByText("(you)")).toBeVisible();

        const teamList = screen
            .getByRole("heading", { name: "Teams", level: 2 })
            .closest("section");

        if (!teamList) {
            throw new Error("Teams section was not found.");
        }

        expect(
            within(teamList).queryByRole("button", { name: new RegExp(teamOne.name, "i") })
        ).toBeNull();
    });

    it("lets a developer become Scrum Master of their own team and step down", async () => {
        saveSessionUser({
            id: developerOne.id,
            username: "team-one-developer",
            first_name: "Team",
            last_name: "Developer",
            role: "DEVELOPER",
        });

        render(<Teams />, { wrapper: AuthProvider });

        const myTeam = await screen.findByRole("region", { name: "My Team" });
        fireEvent.click(
            await within(myTeam).findByRole("button", { name: "Become Scrum Master" })
        );

        expect(
            await screen.findByText("You are now the Scrum Master of your team.")
        ).toBeInTheDocument();
        expect(await within(myTeam).findByText("SCRUM MASTER")).toBeInTheDocument();

        fireEvent.click(
            await within(myTeam).findByRole("button", { name: "Step down as Scrum Master" })
        );

        expect(
            await screen.findByText("You are no longer the Scrum Master.")
        ).toBeInTheDocument();
    });

    it("lets the Scrum Master open a team member and manage their unavailability", async () => {
        server.use(
            http.get("/api/users/:userId/", () => HttpResponse.json(developerOne)),
            http.get("/api/users/:userId/absences/", () => HttpResponse.json([]))
        );
        saveSessionUser({
            id: developerOne.id,
            username: "team-one-developer",
            first_name: "Team",
            last_name: "Developer",
            role: "DEVELOPER",
        });

        render(<Teams />, { wrapper: AuthProvider });

        const myTeam = await screen.findByRole("region", { name: "My Team" });
        // Not Scrum Master yet: the members can't be opened.
        expect(
            within(myTeam).queryByRole("button", { name: `View ${developerName(developerOne)}` })
        ).toBeNull();

        fireEvent.click(
            await within(myTeam).findByRole("button", { name: "Become Scrum Master" })
        );
        fireEvent.click(
            await within(myTeam).findByRole("button", { name: `View ${developerName(developerOne)}` })
        );

        expect(await screen.findByRole("heading", { name: "View User" })).toBeInTheDocument();
        expect(
            await screen.findByRole("button", { name: "Manage Unavailability" })
        ).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Edit User" })).toBeNull();
    });
    
    it("allows product owners to view teams without creating teams or changing membership", async () => {
        sessionStorage.setItem("scrumflow.user", JSON.stringify({
            username: "teams-owner",
            name: "Product Owner",
            role: "PRODUCT_OWNER",
            permissions: {
                canManageTeams: true,
            },
        }));

        await renderTeams();

        expect(screen.getByText("View teams and their members.")).toBeVisible();
        expect(screen.queryByRole("button", { name: /New Team/i })).toBeNull();
        expect(screen.queryByRole("button", { name: "Team actions" })).toBeNull();
        expect(screen.queryByRole("button", { name: "+ Add Members" })).toBeNull();
        expect(screen.queryByRole("button", {
            name: `Remove ${developerName(developerOne)} from ${teamOne.name}`,
        })).toBeNull();
        expect(screen.queryByRole("button", {
            name: `Drag ${developerName(developerTwo)} to assign to a team`,
        })).toBeNull();
    });

    it("displays only active developers", async () => {
        await renderTeams();

        expect(
            screen.getByText(developerName(developerOne))
        ).toBeInTheDocument();

        expect(
            screen.getByText(developerName(developerTwo))
        ).toBeInTheDocument();

        expect(
            screen.queryByText(
                developerName(inactiveDeveloper)
            )
        ).not.toBeInTheDocument();
    });

    it("shows each developer's availability in the sprint", async () => {
        server.use(
            http.get(`${API_ENDPOINTS.TEAMS}availability/`, () =>
                HttpResponse.json([
                    { user: developerOne.id, availability_percent: 80 },
                    { user: developerTwo.id, availability_percent: 45 },
                ])
            )
        );

        await renderTeams();

        // developerOne is in the selected team, developerTwo is not in a team.
        expect(await screen.findByText("80%")).toBeInTheDocument();
        expect(screen.getByText("45%")).toBeInTheDocument();
    });

    it("reloads the data from the backend when the user comes back to the tab", async () => {
        await renderTeams();
        expect(await screen.findAllByText("100%")).not.toHaveLength(0);

        // Someone adds an absence on the Users page meanwhile.
        server.use(
            http.get(`${API_ENDPOINTS.TEAMS}availability/`, () =>
                HttpResponse.json([
                    { user: developerOne.id, availability_percent: 60 },
                    { user: developerTwo.id, availability_percent: 100 },
                ])
            )
        );
        fireEvent.focus(window);

        expect(await screen.findByText("60%")).toBeInTheDocument();
        // Reloading happens in the background.
        expect(screen.queryByText("Loading teams...")).not.toBeInTheDocument();
    });

    it("displays developers who are not assigned to a team", async () => {
        await renderTeams();

        expect(
            screen.getByText(developerName(developerTwo))
        ).toBeInTheDocument();

        expect(
            screen.queryByRole("button", {
                name: `Remove ${developerName(developerTwo)} from ${teamOne.name}`,
            })
        ).not.toBeInTheDocument();
    });

    it("opens the active sprint and shows finished sprints as read-only", async () => {
        // Sprint 1 has ended, Sprint 2 is running.
        server.use(...createTeamsHandlers([
            { ...testSprints[0], status: "Finished" },
            { ...testSprints[1], status: "Active" },
        ]));

        await renderTeams();

        expect(
            screen.getByRole("combobox", { name: "Select sprint" })
        ).toHaveTextContent("Sprint 2");
        expect(
            screen.getByRole("button", { name: "+ Add Members" })
        ).toBeInTheDocument();

        fireEvent.click(screen.getByRole("combobox", { name: "Select sprint" }));
        fireEvent.click(screen.getByRole("option", { name: /Sprint 1/ }));

        expect(
            await screen.findByText("This sprint has ended, so its teams can't be changed.")
        ).toBeInTheDocument();
        expect(
            screen.queryByRole("button", { name: "+ Add Members" })
        ).not.toBeInTheDocument();
        expect(
            screen.queryByRole("button", { name: "+ New Team" })
        ).not.toBeInTheDocument();
        expect(
            screen.queryByRole("button", {
                name: `Remove ${developerName(developerOne)} from ${teamOne.name}`,
            })
        ).not.toBeInTheDocument();
    });

    it("shows deleted developers in the teams of past sprints", async () => {
        server.use(...createTeamsHandlers([
            { ...testSprints[0], status: "Finished" },
            { ...testSprints[1], status: "Active" },
        ]));
        server.use(
            http.get("/api/memberships/", ({ request }) => {
                const sprint = new URL(request.url).searchParams.get("sprint");
                if (sprint !== String(testSprints[0].id)) return HttpResponse.json([]);
                return HttpResponse.json([{
                    id: 1,
                    user: inactiveDeveloper.id,
                    team: teamOne.id,
                    sprint: testSprints[0].id,
                    role: "DEVELOPER",
                    user_name: developerName(inactiveDeveloper),
                    user_email: inactiveDeveloper.email,
                    user_is_active: false,
                }]);
            })
        );

        await renderTeams();

        fireEvent.click(screen.getByRole("combobox", { name: "Select sprint" }));
        fireEvent.click(screen.getByRole("option", { name: /Sprint 1/ }));

        expect(
            await screen.findByText(`${developerName(inactiveDeveloper)} (deleted)`)
        ).toBeInTheDocument();
    });

    it("searches sprints and displays memberships for the selected sprint", async () => {
        await renderTeams();

        expect(
            screen.getByRole("button", {
                name: `Remove ${developerName(developerOne)} from ${teamOne.name}`,
            })
        ).toBeInTheDocument();

        fireEvent.click(screen.getByRole("combobox", { name: "Select sprint" }));
        fireEvent.change(screen.getByRole("searchbox", { name: "Search sprints" }), {
            target: { value: "Sprint 2" },
        });
        expect(screen.getByRole("option", { name: /Sprint 2/ })).toBeInTheDocument();
        expect(screen.queryByRole("option", { name: /Sprint 1/ })).not.toBeInTheDocument();
        fireEvent.click(screen.getByRole("option", { name: /Sprint 2/ }));

        expect(
            await screen.findByRole("button", {
                name: `Remove ${developerName(developerTwo)} from ${teamOne.name}`,
            })
        ).toBeInTheDocument();
        expect(
            screen.queryByRole("button", {
                name: `Remove ${developerName(developerOne)} from ${teamOne.name}`,
            })
        ).not.toBeInTheDocument();
    });

    it("shows a no-results message when no sprint matches the search", async () => {
        await renderTeams();

        fireEvent.click(screen.getByRole("combobox", { name: "Select sprint" }));
        fireEvent.change(screen.getByRole("searchbox", { name: "Search sprints" }), {
            target: { value: "Unknown sprint" },
        });

        expect(screen.getByText("No sprints found")).toBeInTheDocument();
        expect(screen.queryByRole("option")).not.toBeInTheDocument();
    });

    it("shows an empty state when the sprint endpoint returns no sprints", async () => {
        server.use(...createTeamsHandlers([]));
        render(<Teams />, { wrapper: AuthProvider });

        expect(
            await screen.findByText("No sprints available. Create a sprint to view team members.")
        ).toBeInTheDocument();
        expect(screen.getByRole("combobox", { name: "Select sprint" })).toBeDisabled();
    });

    it("shows the empty state when the backend returns no teams", async () => {
        server.use(
            http.get(API_ENDPOINTS.TEAMS, () =>
                HttpResponse.json([])
            )
        );

        render(<Teams />, { wrapper: AuthProvider });

        expect(
            await screen.findByText("No team selected")
        ).toBeInTheDocument();
    });

    it("shows an error when the initial teams request fails", async () => {
        server.use(
            http.get(API_ENDPOINTS.TEAMS, () =>
                HttpResponse.json(
                    { detail: "Unable to load teams." },
                    { status: 500 }
                )
            )
        );

        render(<Teams />, { wrapper: AuthProvider });

        expect(
            await screen.findByText("Unable to load teams.")
        ).toBeInTheDocument();
    });

    it("shows an error when the developers request fails", async () => {
        server.use(
            http.get(API_ENDPOINTS.USERS, () =>
                HttpResponse.json(
                    { detail: "Unable to load developers." },
                    { status: 500 }
                )
            )
        );

        render(<Teams />, { wrapper: AuthProvider });

        expect(
            await screen.findByText(
                "Unable to load developers."
            )
        ).toBeInTheDocument();
    });

    /* ---------------------------------------------------------------------- */
    /* Team selection and search                                              */
    /* ---------------------------------------------------------------------- */

    it("shows each team's capacity in the team list", async () => {
        await renderTeams();

        const teamOneButton = screen.getByRole("button", {
            name: new RegExp(teamOne.name, "i"),
            pressed: true,
        });

        expect(
            within(teamOneButton).getByText(`${initialCapacityPoints} pts`)
        ).toBeInTheDocument();
    });

    it("selects another team and displays its details", async () => {
        await renderTeams();

        const secondTeamButton = screen.getByRole("button", {
            name: new RegExp(teamTwo.name, "i"),
        });

        fireEvent.click(secondTeamButton);

        expect(secondTeamButton).toHaveAttribute(
            "aria-pressed",
            "true"
        );

        expect(
            screen.getByRole("heading", {
                name: teamTwo.name,
            })
        ).toBeInTheDocument();
    });

    it("filters teams by name", async () => {
        await renderTeams();

        const search = screen.getByRole("searchbox", {
            name: "Search teams",
        });

        fireEvent.change(search, {
            target: { value: teamTwo.name },
        });

        expect(
            screen.getByRole("button", {
                name: new RegExp(teamTwo.name, "i"),
            })
        ).toBeInTheDocument();

        const teamList = screen
            .getByRole("heading", {
                name: "Teams",
                level: 2,
            })
            .closest("section");

        if (!teamList) {
            throw new Error("Teams section was not found.");
        }

        expect(
            within(teamList).queryByRole("button", {
                name: new RegExp(teamOne.name, "i"),
            })
        ).not.toBeInTheDocument();
    });

    it("clears the team search with the clear button", async () => {
        await renderTeams();

        const search = screen.getByRole("searchbox", {
            name: "Search teams",
        });

        fireEvent.change(search, {
            target: { value: teamTwo.name },
        });

        const teamList = screen
            .getByRole("heading", { name: "Teams", level: 2 })
            .closest("section");

        if (!teamList) {
            throw new Error("Teams section was not found.");
        }

        fireEvent.click(
            within(teamList).getByRole("button", { name: "Clear search" })
        );

        expect(search).toHaveValue("");
        expect(
            within(teamList).getByRole("button", {
                name: new RegExp(teamOne.name, "i"),
            })
        ).toBeInTheDocument();
    });

    it("displays an empty search result when no team matches", async () => {
        await renderTeams();

        const search = screen.getByRole("searchbox", {
            name: "Search teams",
        });

        fireEvent.change(search, {
            target: { value: `Unknown-${crypto.randomUUID()}` },
        });

        expect(
            screen.getByText("No teams found.")
        ).toBeInTheDocument();
    });

    /* ---------------------------------------------------------------------- */
    /* Create Team                                                            */
    /* ---------------------------------------------------------------------- */

    it("opens and closes the Create Team modal", async () => {
        await renderTeams();

        await openCreateTeamModal();

        expect(
            screen.getByLabelText(/Team Name/i)
        ).toBeInTheDocument();

        fireEvent.click(
            screen.getByRole("button", {
                name: "Cancel",
            })
        );

        expect(
            screen.queryByRole("heading", {
                name: "Create Team",
            })
        ).not.toBeInTheDocument();
    });

    it("closes the developer list when clicking outside it", async () => {
        await renderTeams();
        await openCreateTeamModal();

        fireEvent.click(
            screen.getByRole("button", { name: "Toggle developer list" })
        );
        expect(
            screen.getByRole("group", { name: "Available developers" })
        ).toBeInTheDocument();

        fireEvent.mouseDown(screen.getByLabelText(/Team Name/i));

        expect(
            screen.queryByRole("group", { name: "Available developers" })
        ).not.toBeInTheDocument();
    });
    
    it("requires a team name", async () => {
        await renderTeams();

        await openCreateTeamModal();

        expect(
            screen.getByLabelText(/Team Name/i)
        ).toBeRequired();
    });

    it("creates a team without members", async () => {
        await renderTeams();
        const newTeamName = `Empty-${crypto.randomUUID()}`;

        const requests = recordCreateRequests();

        await submitTeamWithoutMembers(newTeamName);
        await chooseApplyTo("Only this sprint");

        expect(
            await screen.findByText("Team created successfully!")
        ).toBeInTheDocument();
        expect(
            screen.getByRole("heading", { name: newTeamName })
        ).toBeInTheDocument();
        expect(requests.teams).toEqual([{
            name: newTeamName,
            description: "",
            sprint: TEST_SPRINT_ID,
            apply_to: "sprint",
        }]);
        expect(requests.memberships).toEqual([]);
    });

    it("asks which sprints the new team should be in", async () => {
        await renderTeams();
        const newTeamName = `Question-${crypto.randomUUID()}`;

        const question = await submitTeamWithoutMembers(newTeamName);

        expect(question).toHaveTextContent(
            `Should ${newTeamName} be only in Sprint 1, or also in all the sprints after it?`
        );
        expect(question).not.toHaveTextContent("Should this change apply");
    });

    it("keeps the default question when members are added to a team", async () => {
        await renderTeams();

        fireEvent.click(screen.getByRole("button", { name: "+ Add Members" }));
        fireEvent.click(
            screen.getByRole("checkbox", {
                name: new RegExp(developerName(developerTwo), "i"),
            })
        );
        fireEvent.click(screen.getByRole("button", { name: "Confirm Assignment" }));

        expect(
            await screen.findByRole("dialog", {
                name: `Add ${developerName(developerTwo)} to ${teamOne.name}`,
            })
        ).toHaveTextContent(
            "Should this change apply only to Sprint 1, or also to all the sprints after it?"
        );
    });

    it.each([
        ["Only this sprint", "sprint"],
        ["This and following sprints", "following"],
    ] as const)(
        "sends the answer \"%s\" for the team and all its members",
        async (answer, applyTo) => {
            // Nobody is in a team yet, so both developers can be selected.
            server.use(
                http.get("/api/memberships/", () => HttpResponse.json([]))
            );
            await renderTeams();
            const requests = recordCreateRequests();
            const newTeamName = `Members-${crypto.randomUUID()}`;

            await openCreateTeamModal();
            fireEvent.change(screen.getByLabelText(/Team Name/i), {
                target: { value: newTeamName },
            });
            await selectDeveloper(developerOne);
            await selectDeveloper(developerTwo);
            fireEvent.click(screen.getByRole("button", { name: "Create Team" }));

            const title = await screen.findByRole("heading", {
                name: new RegExp(`^Create ${newTeamName} with `),
            });
            expect(title).toHaveTextContent(developerName(developerOne));
            expect(title).toHaveTextContent(developerName(developerTwo));
            await chooseApplyTo(answer);

            await screen.findByText("Team created and developers assigned successfully!");
            expect(requests.teams).toEqual([
                expect.objectContaining({ name: newTeamName, apply_to: applyTo }),
            ]);
            expect(requests.memberships).toHaveLength(2);
            expect(requests.memberships).toEqual(expect.arrayContaining(
                [developerOne, developerTwo].map((developer) =>
                    expect.objectContaining({
                        user: developer.id,
                        sprint: TEST_SPRINT_ID,
                        apply_to: applyTo,
                    })
                )
            ));
        }
    );

    it("creates nothing and keeps Create Team open when the question is cancelled", async () => {
        await renderTeams();
        const requests = recordCreateRequests();
        const newTeamName = `Cancelled-${crypto.randomUUID()}`;

        const question = await submitTeamWithoutMembers(newTeamName);
        fireEvent.click(within(question).getByRole("button", { name: "Cancel" }));

        await waitFor(() => expect(question).not.toBeInTheDocument());
        expect(
            screen.getByRole("dialog", { name: "Create Team" })
        ).toBeInTheDocument();
        expect(screen.getByLabelText(/Team Name/i)).toHaveValue(newTeamName);
        // It can be submitted again.
        await waitFor(() =>
            expect(screen.getByRole("button", { name: "Create Team" })).toBeEnabled()
        );
        expect(requests).toEqual({ teams: [], memberships: [] });
    });

    it("rejects duplicate team names regardless of letter casing", async () => {
        await renderTeams();

        await openCreateTeamModal();

        fireEvent.change(
            screen.getByLabelText(/Team Name/i),
            {
                target: {
                    value: teamOne.name.toLowerCase(),
                },
            }
        );

        await selectDeveloper(developerTwo);

        fireEvent.click(
            screen.getByRole("button", {
                name: "Create Team",
            })
        );

        expect(
            screen.getByRole("alert")
        ).toHaveTextContent(
            "A team with this name already exists."
        );
    });

    it("creates a team and assigns the selected developer through the API", async () => {
        await renderTeams();

        const newTeamName =
            `Created-${crypto.randomUUID()}`;

        await createTeamThroughUI(newTeamName);

        expect(
            await screen.findByText(
                "Team created and developers assigned successfully!"
            )
        ).toBeInTheDocument();

        expect(
            screen.getByRole("heading", {
                name: newTeamName,
            })
        ).toBeInTheDocument();

        expect(
            screen.getByText(developerName(developerTwo))
        ).toBeInTheDocument();

        expect(
            screen.getByRole("button", {
                name: new RegExp(newTeamName, "i"),
                pressed: true,
            })
        ).toBeInTheDocument();
    });

    it("trims whitespace from a team name before creating it", async () => {
        await renderTeams();

        const newTeamName =
            `Trimmed-${crypto.randomUUID()}`;

        await openCreateTeamModal();

        fireEvent.change(
            screen.getByLabelText(/Team Name/i),
            {
                target: {
                    value: `  ${newTeamName}  `,
                },
            }
        );

        await selectDeveloper(developerTwo);

        fireEvent.click(
            screen.getByRole("button", {
                name: "Create Team",
            })
        );

        await chooseApplyTo();

        expect(
            await screen.findByRole("heading", {
                name: newTeamName,
            })
        ).toBeInTheDocument();
    });

    it("shows a backend validation error when team creation fails", async () => {
        server.use(
            http.post(API_ENDPOINTS.TEAMS, () =>
                HttpResponse.json(
                    {
                        name: [
                            "A team with this name already exists.",
                        ],
                    },
                    { status: 400 }
                )
            )
        );

        await renderTeams();
        await openCreateTeamModal();

        fireEvent.change(
            screen.getByLabelText(/Team Name/i),
            {
                target: {
                    value: `New-${crypto.randomUUID()}`,
                },
            }
        );

        await selectDeveloper(developerTwo);

        fireEvent.click(
            screen.getByRole("button", {
                name: "Create Team",
            })
        );

        await chooseApplyTo();

        expect(
            await screen.findByRole("alert")
        ).toHaveTextContent(
            "A team with this name already exists."
        );
    });

    /* ---------------------------------------------------------------------- */
    /* Edit Team                                                              */
    /* ---------------------------------------------------------------------- */

    it("opens Edit Team and updates the team name and description", async () => {
        await renderTeams();

        fireEvent.click(
            screen.getByRole("button", {
                name: "Team actions",
            })
        );

        fireEvent.click(
            screen.getByRole("button", {
                name: "Edit team",
            })
        );

        expect(
            screen.getByRole("heading", {
                name: "Edit Team",
            })
        ).toBeInTheDocument();
        const updatedName =
            `Updated-${crypto.randomUUID()}`;

        const updatedDescription =
            `Updated-${crypto.randomUUID()}`;

        fireEvent.change(
            screen.getByLabelText(/Team Name/i),
            {
                target: { value: updatedName },
            }
        );

        fireEvent.change(
            screen.getByLabelText("Description"),
            {
                target: { value: updatedDescription },
            }
        );

        fireEvent.click(
            screen.getByRole("button", {
                name: "Save Changes",
            })
        );

        expect(
            await screen.findByText(
                "Team updated successfully!"
            )
        ).toBeInTheDocument();

        expect(
            screen.getByRole("heading", {
                name: updatedName,
            })
        ).toBeInTheDocument();

        expect(
            screen.getByText(updatedDescription)
        ).toBeInTheDocument();
    });

    it("saves Edit Team without deleting or creating memberships", async () => {
        await renderTeams();

        fireEvent.click(screen.getByRole("button", { name: "Team actions" }));
        fireEvent.click(screen.getByRole("button", { name: "Edit team" }));

        // Someone else adds a member while the modal is open, so the
        // page's member list is out of date.
        await createMembership({
            user: developerTwo.id,
            team: teamOne.id,
            sprint: TEST_SPRINT_ID,
        });
        const membershipChanges: string[] = [];
        server.events.on("request:start", ({ request }) => {
            if (
                request.url.includes("/api/memberships/")
                && (request.method === "DELETE" || request.method === "POST")
            ) {
                membershipChanges.push(`${request.method} ${request.url}`);
            }
        });
        const updatedName = `Updated-${crypto.randomUUID()}`;
        fireEvent.change(screen.getByLabelText(/Team Name/i), {
            target: { value: updatedName },
        });
        fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));

        expect(
            await screen.findByText("Team updated successfully!")
        ).toBeInTheDocument();
        expect(
            screen.getByRole("heading", { name: updatedName })
        ).toBeInTheDocument();
        // The member added meanwhile is not removed, nothing else changes.
        expect(membershipChanges).toEqual([]);
        expect(
            await screen.findByRole("button", {
                name: `Remove ${developerName(developerTwo)} from ${updatedName}`,
            })
        ).toBeInTheDocument();
    });

    it("does not show team members in the Edit Team modal", async () => {
        await renderTeams();

        fireEvent.click(
            screen.getByRole("button", {
                name: "Team actions",
            })
        );

        fireEvent.click(
            screen.getByRole("button", {
                name: "Edit team",
            })
        );

        const dialog = screen.getByRole("dialog");
        expect(within(dialog).queryByText("Team Members")).not.toBeInTheDocument();
        expect(
            within(dialog).queryByRole("button", {
                name: `Remove ${developerName(developerOne)}`,
            })
        ).not.toBeInTheDocument();
    });

    /* ---------------------------------------------------------------------- */
    /* Membership management                                                  */
    /* ---------------------------------------------------------------------- */

    it("removes a developer from the selected team", async () => {
        await renderTeams();

        const removeButton = screen.getByRole("button", {
            name: `Remove ${developerName(developerOne)} from ${teamOne.name}`,
        });

        fireEvent.click(removeButton);

        await chooseApplyTo();

        expect(
            await screen.findByText(
                "Team member removed successfully!"
            )
        ).toBeInTheDocument();

        expect(
            screen.queryByRole("button", {
                name: `Remove ${developerName(developerOne)} from ${teamOne.name}`,
            })
        ).not.toBeInTheDocument();

        expect(
            screen.getByText(
                "No members assigned to this team yet."
            )
        ).toBeInTheDocument();
    });

    it("warns that removing the last developer also removes the refined capacity", async () => {
        setRefinedCapacityForTest(teamOne.id, TEST_SPRINT_ID, 99);
        await renderTeams();

        fireEvent.click(
            screen.getByRole("button", {
                name: `Remove ${developerName(developerOne)} from ${teamOne.name}`,
            })
        );

        expect(
            await screen.findByText(/is the last member, so the refined capacity of/)
        ).toBeInTheDocument();

        await chooseApplyTo();

        expect(
            await screen.findByText(/so its refined capacity was removed/)
        ).toBeInTheDocument();
    });

    it("adds a developer using the Add Members modal", async () => {
        await renderTeams();

        fireEvent.click(
            screen.getByRole("button", {
                name: "+ Add Members",
            })
        );

        expect(
            screen.getByRole("heading", {
                name: "Add Members",
            })
        ).toBeInTheDocument();

        fireEvent.click(
            screen.getByRole("checkbox", {
                name: new RegExp(
                    developerName(developerTwo),
                    "i"
                ),
            })
        );

        fireEvent.click(
            screen.getByRole("button", {
                name: "Confirm Assignment",
            })
        );

        await chooseApplyTo();

        expect(
            await screen.findByText(
                "Team members added successfully!"
            )
        ).toBeInTheDocument();

        expect(
            screen.getByText(developerName(developerTwo))
        ).toBeInTheDocument();
    });

    it("warns that a refined capacity stays the same when developers are added", async () => {
        setRefinedCapacityForTest(teamOne.id, TEST_SPRINT_ID, 99);
        await renderTeams();

        fireEvent.click(screen.getByRole("button", { name: "+ Add Members" }));
        fireEvent.click(
            screen.getByRole("checkbox", {
                name: new RegExp(developerName(developerTwo), "i"),
            })
        );
        fireEvent.click(screen.getByRole("button", { name: "Confirm Assignment" }));

        expect(
            await screen.findByText(/This team has a refined capacity of/)
        ).toBeInTheDocument();

        await chooseApplyTo();

        expect(
            await screen.findByText(/Capacity stays at the refined 99 PTS/)
        ).toBeInTheDocument();
        expect(
            screen.getByText(/Use the pencil icon to change it/)
        ).toBeInTheDocument();
    });

    it("sends apply_to=following when members are added for the following sprints", async () => {
        let receivedApplyTo: unknown;

        server.use(
            http.post("/api/memberships/", async ({ request }) => {
                const payload = await request.json() as { apply_to?: string };
                receivedApplyTo = payload.apply_to;
                return HttpResponse.json(
                    { id: 999, user: developerTwo.id, team: teamOne.id, sprint: 1, role: "DEVELOPER" },
                    { status: 201 }
                );
            })
        );

        await renderTeams();

        fireEvent.click(screen.getByRole("button", { name: "+ Add Members" }));
        fireEvent.click(
            screen.getByRole("checkbox", {
                name: new RegExp(developerName(developerTwo), "i"),
            })
        );
        fireEvent.click(screen.getByRole("button", { name: "Confirm Assignment" }));

        await chooseApplyTo("This and following sprints");

        await waitFor(() => expect(receivedApplyTo).toBe("following"));
    });

    it("does not add members when the apply_to question is cancelled", async () => {
        let postCalls = 0;

        server.use(
            http.post("/api/memberships/", () => {
                postCalls += 1;
                return HttpResponse.json({}, { status: 201 });
            })
        );

        await renderTeams();

        fireEvent.click(screen.getByRole("button", { name: "+ Add Members" }));
        fireEvent.click(
            screen.getByRole("checkbox", {
                name: new RegExp(developerName(developerTwo), "i"),
            })
        );
        fireEvent.click(screen.getByRole("button", { name: "Confirm Assignment" }));

        await screen.findByRole("button", { name: "This and following sprints" });

        // The question is the last modal opened, so its close button is the last one.
        const dialogs = screen.getAllByRole("dialog");
        fireEvent.click(dialogs[dialogs.length - 1].parentElement!);

        await waitFor(() =>
            expect(
                screen.queryByRole("button", { name: "This and following sprints" })
            ).not.toBeInTheDocument()
        );
        expect(postCalls).toBe(0);
    });

    it("removes a developer also from the following sprints", async () => {
        let receivedUrl = "";

        server.use(
            http.delete("/api/memberships/:membershipId/", ({ request }) => {
                receivedUrl = request.url;
                return new HttpResponse(null, { status: 204 });
            })
        );

        await renderTeams();

        fireEvent.click(
            screen.getByRole("button", {
                name: `Remove ${developerName(developerOne)} from ${teamOne.name}`,
            })
        );

        expect(
            await screen.findByRole("heading", {
                name: `Remove ${developerName(developerOne)} from ${teamOne.name}`,
            })
        ).toBeInTheDocument();

        await chooseApplyTo("This and following sprints");

        await waitFor(() =>
            expect(receivedUrl).toContain("?apply_to=following")
        );
    });

    it("closes the Add Members modal without changing membership when cancelled", async () => {
        await renderTeams();

        fireEvent.click(
            screen.getByRole("button", {
                name: "+ Add Members",
            })
        );

        expect(
            screen.getByRole("heading", {
                name: "Add Members",
            })
        ).toBeInTheDocument();

        fireEvent.click(
            screen.getByRole("button", {
                name: "Cancel",
            })
        );
        expect(
            screen.queryByRole("heading", {
                name: "Add Members",
            })
        ).not.toBeInTheDocument();

        expect(
            screen.getByText(developerName(developerOne))
        ).toBeInTheDocument();

        expect(
            screen.queryByRole("button", {
                name: `Remove ${developerName(developerTwo)} from ${teamOne.name}`,
            })
        ).not.toBeInTheDocument();
    });

    /* ---------------------------------------------------------------------- */
    /* Delete Team                                                            */
    /* ---------------------------------------------------------------------- */
    it("deletes a team after confirmation", async () => {
        await renderTeams();

        fireEvent.click(
            screen.getByRole("button", {
                name: "Team actions",
            })
        );

        fireEvent.click(
            screen.getByRole("button", {
                name: "Delete team",
            })
        );

        // The confirmation is a modal, not window.confirm.
        const dialog = screen.getByRole("dialog");

        expect(
            within(dialog).getByRole("heading", {
                name: `Delete ${teamOne.name}?`,
            })
        ).toBeInTheDocument();

        fireEvent.click(
            within(dialog).getByRole("button", {
                name: "Delete team",
            })
        );

        expect(
            await screen.findByText(
                `"${teamOne.name}" deleted successfully!`
            )
        ).toBeInTheDocument();

        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

        expect(
            screen.queryByRole("button", {
                name: new RegExp(teamOne.name, "i"),
            })
        ).not.toBeInTheDocument();

        expect(
            screen.getByRole("heading", {
                name: teamTwo.name,
            })
        ).toBeInTheDocument();
    });

    it("deletes a team only from the selected sprint by default", async () => {
        await renderTeams();

        const dialog = openDeleteTeamDialog();
        expect(
            within(dialog).getByRole("checkbox", {
                name: "Also delete it from the sprints after Sprint 1",
            })
        ).not.toBeChecked();
        fireEvent.click(
            within(dialog).getByRole("button", { name: "Delete team" })
        );
        await screen.findByText(`"${teamOne.name}" deleted successfully!`);

        // The next sprint still has the team (TEAM-5a).
        await switchToSprint("Sprint 2");
        expect(
            await screen.findByRole("button", { name: new RegExp(teamOne.name, "i") })
        ).toBeInTheDocument();
    });

    it("deletes a team from the following sprints when ticked", async () => {
        await renderTeams();

        const dialog = openDeleteTeamDialog();
        fireEvent.click(
            within(dialog).getByRole("checkbox", {
                name: "Also delete it from the sprints after Sprint 1",
            })
        );
        fireEvent.click(
            within(dialog).getByRole("button", { name: "Delete team" })
        );
        await screen.findByText(`"${teamOne.name}" deleted successfully!`);

        await switchToSprint("Sprint 2");
        await screen.findByRole("heading", { name: teamTwo.name });
        expect(
            screen.queryByRole("button", { name: new RegExp(teamOne.name, "i") })
        ).not.toBeInTheDocument();
    });

    it("does not show a team created only for this sprint in the next sprint", async () => {
        await renderTeams();
        const newTeamName = `One-sprint-${crypto.randomUUID()}`;

        await createTeamThroughUI(newTeamName, "Only this sprint");
        await screen.findByRole("heading", { name: newTeamName });

        await switchToSprint("Sprint 2");
        // The new team was selected, so another one is selected instead.
        expect(
            await screen.findByRole("heading", { name: teamOne.name })
        ).toBeInTheDocument();
        expect(screen.queryByText(newTeamName)).not.toBeInTheDocument();
    });

    it("shows a team created for the following sprints and its members in the next sprint", async () => {
        await renderTeams();
        const newTeamName = `Following-${crypto.randomUUID()}`;

        await createTeamThroughUI(newTeamName, "This and following sprints");
        await screen.findByRole("heading", { name: newTeamName });

        await switchToSprint("Sprint 2");
        // The members of Sprint 2 are loaded: developerTwo left teamOne there.
        await waitFor(() =>
            expect(
                screen.getByRole("button", { name: new RegExp(teamOne.name) })
            ).toHaveTextContent("0 members")
        );
        expect(
            screen.getByRole("heading", { name: newTeamName })
        ).toBeInTheDocument();
        expect(
            screen.getByRole("button", {
                name: `Remove ${developerName(developerTwo)} from ${newTeamName}`,
            })
        ).toBeInTheDocument();
    });

    it("does not delete a team when deletion is cancelled", async () => {
        await renderTeams();

        fireEvent.click(
            screen.getByRole("button", {
                name: "Team actions",
            })
        );

        fireEvent.click(
            screen.getByRole("button", {
                name: "Delete team",
            })
        );

        const dialog = screen.getByRole("dialog");

        fireEvent.click(
            within(dialog).getByRole("button", {
                name: "Cancel",
            })
        );

        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

        expect(
            screen.getByRole("button", {
                name: new RegExp(teamOne.name, "i"),
                pressed: true,
            })
        ).toBeInTheDocument();

        expect(
            screen.queryByText(
                `"${teamOne.name}" deleted successfully!`
            )
        ).not.toBeInTheDocument();
    });


    /* ---------------------------------------------------------------------- */
    /* Refined team capacity (PB-26)                                          */
    /* ---------------------------------------------------------------------- */

    describe("refined team capacity", () => {
        // Bigger than any calculated test capacity (max 50), so it can't clash.
        const REFINED_POINTS = 99;

        afterEach(() => {
            server.events.removeAllListeners();
        });

        it("lets the EM refine the capacity of the selected sprint only", async () => {
            const requests = recordRefineRequests();
            await renderTeams();

            const dialog = await openRefineCapacityDialog();
            expect(within(dialog).getByText(`${teamOne.name} · Sprint 1`)).toBeInTheDocument();
            expect(
                within(dialog).getByRole("radio", { name: /Calculated from availability/ })
            ).toBeChecked();

            fireEvent.change(
                within(dialog).getByLabelText("Custom capacity in points"),
                { target: { value: String(REFINED_POINTS) } }
            );
            expect(
                within(dialog).getByRole("radio", { name: /Custom capacity/ })
            ).toBeChecked();

            fireEvent.click(within(dialog).getByRole("button", { name: "Save Changes" }));

            expect(
                await screen.findByText("Team capacity refined successfully!")
            ).toBeInTheDocument();
            expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
            expect(screen.getByText(`${REFINED_POINTS} PTS`)).toBeInTheDocument();
            expect(screen.getByText("Refined")).toHaveAttribute(
                "title",
                `Calculated: ${initialCapacityPoints} PTS`
            );
            expect(requests).toEqual([{
                sprint: TEST_SPRINT_ID,
                refined_points: REFINED_POINTS,
                apply_to: "sprint",
            }]);
        });

        it("sends apply_to=following when the following sprints are ticked", async () => {
            const requests = recordRefineRequests();
            await renderTeams();

            const dialog = await openRefineCapacityDialog();
            fireEvent.change(
                within(dialog).getByLabelText("Custom capacity in points"),
                { target: { value: String(REFINED_POINTS) } }
            );
            fireEvent.click(
                within(dialog).getByRole("checkbox", {
                    name: "Also apply to the sprints after Sprint 1",
                })
            );
            fireEvent.click(within(dialog).getByRole("button", { name: "Save Changes" }));

            await screen.findByText("Team capacity refined successfully!");
            expect(requests).toEqual([{
                sprint: TEST_SPRINT_ID,
                refined_points: REFINED_POINTS,
                apply_to: "following",
            }]);
        });

        it("switches a refined team back to the calculated capacity", async () => {
            setRefinedCapacityForTest(teamOne.id, TEST_SPRINT_ID, REFINED_POINTS);
            const requests = recordRefineRequests();
            await renderTeams();

            expect(screen.getByText(`${REFINED_POINTS} PTS`)).toBeInTheDocument();
            expect(screen.getByText("Refined")).toBeInTheDocument();

            const dialog = await openRefineCapacityDialog();
            // Opens on what the team uses now.
            expect(
                within(dialog).getByRole("radio", { name: /Custom capacity/ })
            ).toBeChecked();
            expect(
                within(dialog).getByLabelText("Custom capacity in points")
            ).toHaveValue(REFINED_POINTS);

            fireEvent.click(
                within(dialog).getByRole("radio", { name: /Calculated from availability/ })
            );
            fireEvent.click(within(dialog).getByRole("button", { name: "Save Changes" }));

            expect(
                await screen.findByText("Team capacity is calculated again.")
            ).toBeInTheDocument();
            expect(screen.getByText(`${initialCapacityPoints} PTS`)).toBeInTheDocument();
            expect(screen.queryByText("Refined")).not.toBeInTheDocument();
            expect(requests).toEqual([{
                sprint: TEST_SPRINT_ID,
                refined_points: null,
                apply_to: "sprint",
            }]);
        });

        it("rejects an empty custom capacity without calling the backend", async () => {
            const requests = recordRefineRequests();
            await renderTeams();

            const dialog = await openRefineCapacityDialog();
            fireEvent.change(
                within(dialog).getByLabelText("Custom capacity in points"),
                { target: { value: "" } }
            );
            fireEvent.click(within(dialog).getByRole("button", { name: "Save Changes" }));

            expect(
                await within(dialog).findByRole("alert")
            ).toHaveTextContent("Capacity must be a whole number of 0 or more.");
            expect(requests).toEqual([]);
        });

        it.each(["-1", "2.5"])(
            "does not save %j as a custom capacity",
            async (value) => {
                const requests = recordRefineRequests();
                await renderTeams();

                const dialog = await openRefineCapacityDialog();
                fireEvent.change(
                    within(dialog).getByLabelText("Custom capacity in points"),
                    { target: { value } }
                );
                fireEvent.click(within(dialog).getByRole("button", { name: "Save Changes" }));

                // The number input (min 0, step 1) blocks the form.
                expect(screen.getByRole("dialog")).toBeInTheDocument();
                expect(requests).toEqual([]);
            }
        );

        it("shows the backend error and keeps the dialog open", async () => {
            server.use(
                http.put(`${API_ENDPOINTS.TEAMS}:teamId/capacity/`, () =>
                    HttpResponse.json(
                        { team: ["This team has no members in this sprint."] },
                        { status: 400 }
                    )
                )
            );
            await renderTeams();

            const dialog = await openRefineCapacityDialog();
            fireEvent.change(
                within(dialog).getByLabelText("Custom capacity in points"),
                { target: { value: String(REFINED_POINTS) } }
            );
            fireEvent.click(within(dialog).getByRole("button", { name: "Save Changes" }));

            expect(
                await within(dialog).findByRole("alert")
            ).toHaveTextContent("This team has no members in this sprint.");
            expect(screen.getByRole("dialog")).toBeInTheDocument();
            expect(screen.queryByText("Refined")).not.toBeInTheDocument();
        });

        it("does not change the capacity when the dialog is cancelled", async () => {
            const requests = recordRefineRequests();
            await renderTeams();

            const dialog = await openRefineCapacityDialog();
            fireEvent.change(
                within(dialog).getByLabelText("Custom capacity in points"),
                { target: { value: String(REFINED_POINTS) } }
            );
            fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));

            expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
            expect(screen.getByText(`${initialCapacityPoints} PTS`)).toBeInTheDocument();
            expect(requests).toEqual([]);
        });

        it.each([
            ["DEVELOPER", "teams-developer"],
            ["PRODUCT_OWNER", "teams-owner"],
        ] as const)("hides the refine button from the %s role", async (role, username) => {
            saveSessionUser({
                id: 2,
                username,
                first_name: "Team",
                last_name: "Viewer",
                role,
            });
            await renderTeams();

            expect(
                screen.queryByRole("button", { name: "Refine team capacity" })
            ).not.toBeInTheDocument();
        });

        it("hides the refine button in a finished sprint", async () => {
            server.use(...createTeamsHandlers([
                { ...testSprints[0], status: "Finished" },
                { ...testSprints[1], status: "Active" },
            ]));
            await renderTeams();

            fireEvent.click(screen.getByRole("combobox", { name: "Select sprint" }));
            fireEvent.click(screen.getByRole("option", { name: /Sprint 1/ }));
            await screen.findByText("This sprint has ended, so its teams can't be changed.");

            expect(
                screen.queryByRole("button", { name: "Refine team capacity" })
            ).not.toBeInTheDocument();
        });
    });

    /* ---------------------------------------------------------------------- */
    /* Add Team to Sprint                                                     */
    /* ---------------------------------------------------------------------- */

    describe("add team to sprint", () => {
        /**
         * Records the body of every Add Team to Sprint request.
         */
        function recordAddTeamRequests() {
            const requests: unknown[] = [];

            server.events.on("request:start", async ({ request }) => {
                if (request.method === "POST" && request.url.endsWith("/sprints/")) {
                    requests.push(await request.clone().json());
                }
            });

            return requests;
        }

        async function openAddTeamToSprint() {
            fireEvent.click(
                screen.getByRole("button", { name: "+ Add Team to Sprint" })
            );

            return screen.findByRole("dialog", { name: "Add Team to Sprint" });
        }

        beforeEach(() => {
            // otherTeam was removed from Sprint 1 but is still in Sprint 2,
            // deletedTeam is in no sprint.
            addTeamForTest(otherTeam, [TEST_SPRINT_ID + 1]);
            addTeamForTest(deletedTeam);
        });

        it("shows the button to the EM only, and not in finished sprints", async () => {
            server.use(...createTeamsHandlers([
                { ...testSprints[0], status: "Finished" },
                { ...testSprints[1], status: "Active" },
            ]));
            await renderTeams();

            expect(
                screen.getByRole("button", { name: "+ Add Team to Sprint" })
            ).toBeEnabled();

            fireEvent.click(screen.getByRole("combobox", { name: "Select sprint" }));
            fireEvent.click(screen.getByRole("option", { name: /Sprint 1/ }));
            await screen.findByText("This sprint has ended, so its teams can't be changed.");

            expect(
                screen.queryByRole("button", { name: "+ Add Team to Sprint" })
            ).not.toBeInTheDocument();
        });

        it.each(["DEVELOPER", "PRODUCT_OWNER"] as const)(
            "hides the button from a %s",
            async (role) => {
                saveSessionUser({
                    id: 2,
                    username: "teams-viewer",
                    first_name: "Team",
                    last_name: "Viewer",
                    role,
                });
                await renderTeams();

                expect(
                    screen.queryByRole("button", { name: "+ Add Team to Sprint" })
                ).not.toBeInTheDocument();
            }
        );

        it("lists only the teams not in the sprint and labels deleted ones", async () => {
            await renderTeams();
            const dialog = await openAddTeamToSprint();
            const list = within(dialog).getByRole("group", {
                name: "Teams not in this sprint",
            });

            const otherOption = within(list).getByRole("button", {
                name: otherTeam.name,
            });
            const deletedOption = within(list).getByRole("button", {
                name: new RegExp(deletedTeam.name),
            });
            expect(within(otherOption).queryByText("Deleted")).not.toBeInTheDocument();
            expect(within(deletedOption).getByText("Deleted")).toBeInTheDocument();
            expect(
                within(list).queryByRole("button", { name: new RegExp(teamOne.name) })
            ).not.toBeInTheDocument();
            expect(
                within(list).queryByRole("button", { name: new RegExp(teamTwo.name) })
            ).not.toBeInTheDocument();

            // Nothing selected yet, and members come along by default.
            expect(
                within(dialog).getByRole("button", { name: "Add to Sprint" })
            ).toBeDisabled();
            expect(
                within(dialog).getByRole("checkbox", { name: "Restore user memberships" })
            ).toBeChecked();
        });

        it("shows an empty state when every team is already in the sprint", async () => {
            resetTeamsApiState();
            await renderTeams();
            const dialog = await openAddTeamToSprint();

            expect(
                within(dialog).getByText("Every team is already in this sprint.")
            ).toBeInTheDocument();
        });

        it("adds a deleted team without its members", async () => {
            const requests = recordAddTeamRequests();
            await renderTeams();
            const dialog = await openAddTeamToSprint();

            fireEvent.click(
                within(dialog).getByRole("button", { name: new RegExp(deletedTeam.name) })
            );
            fireEvent.click(
                within(dialog).getByRole("checkbox", { name: "Restore user memberships" })
            );
            fireEvent.click(within(dialog).getByRole("button", { name: "Add to Sprint" }));

            expect(
                await screen.findByText(`${deletedTeam.name} added to the sprint.`)
            ).toBeInTheDocument();
            expect(requests).toEqual([
                { sprint: TEST_SPRINT_ID, with_members: false },
            ]);
            expect(
                screen.queryByRole("dialog", { name: "Add Team to Sprint" })
            ).not.toBeInTheDocument();
            expect(
                await screen.findByRole("heading", { name: deletedTeam.name })
            ).toBeInTheDocument();
        });

        it("adds a team with its members in one step", async () => {
            server.use(
                http.post(`${API_ENDPOINTS.TEAMS}:teamId/sprints/`, () =>
                    HttpResponse.json(
                        { team: otherTeam, members_added: 2 },
                        { status: 201 }
                    )
                )
            );
            const requests = recordAddTeamRequests();
            await renderTeams();
            const dialog = await openAddTeamToSprint();

            fireEvent.click(
                within(dialog).getByRole("button", { name: otherTeam.name })
            );
            fireEvent.click(within(dialog).getByRole("button", { name: "Add to Sprint" }));

            expect(
                await screen.findByText(
                    `${otherTeam.name} added to the sprint, 2 members joined.`
                )
            ).toBeInTheDocument();
            // Only this sprint changes, so there is no apply_to question.
            expect(
                screen.queryByRole("button", { name: "Only this sprint" })
            ).not.toBeInTheDocument();
            expect(requests).toEqual([
                { sprint: TEST_SPRINT_ID, with_members: true },
            ]);
        });

        it("shows a backend error inside the modal", async () => {
            server.use(
                http.post(`${API_ENDPOINTS.TEAMS}:teamId/sprints/`, () =>
                    HttpResponse.json(
                        {
                            name: [
                                `There is already an active team called ${deletedTeam.name}. Rename one of them first.`,
                            ],
                        },
                        { status: 400 }
                    )
                )
            );
            await renderTeams();
            const dialog = await openAddTeamToSprint();

            fireEvent.click(
                within(dialog).getByRole("button", { name: new RegExp(deletedTeam.name) })
            );
            fireEvent.click(
                within(dialog).getByRole("checkbox", { name: "Restore user memberships" })
            );
            fireEvent.click(within(dialog).getByRole("button", { name: "Add to Sprint" }));

            expect(
                await within(dialog).findByRole("alert")
            ).toHaveTextContent(
                `There is already an active team called ${deletedTeam.name}. Rename one of them first.`
            );
            expect(
                screen.getByRole("dialog", { name: "Add Team to Sprint" })
            ).toBeInTheDocument();
        });
    });
});
