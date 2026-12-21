
import { http, HttpResponse } from "msw";

import API_ENDPOINTS from "../../../constants/apiEndPoints";

import type { ApiTeam } from "../teamsTypes";
import type { ApiMembership, ApiTeamCapacity } from "../teamsApi";
import type { ApiSprint } from "../../sprintPlanning/sprintPlanningTypes";

import {
    createTestId,
    initialCapacityPoints,
    initialMemberships,
    initialTeams,
    testSprints,
    users,
} from "./teams.fixtures";

let teams: ApiTeam[] = [];
let memberships: ApiMembership[] = [];
// Refined capacities set by the EM, keyed by "teamId-sprintId".
let refinedCapacities = new Map<string, number>();
// Sprints each team is part of, as "teamId-sprintId" (TeamSprint rows).
let teamSprints = new Set<string>();

let nextTeamId = 0;
let nextMembershipId = 0;

/**
 * Mock capacity calculation for frontend tests.
 *
 * This is intentionally simplified. The real backend calculates
 * capacity using sprint dates and member absences.
 *
 * Here, each membership contributes a fixed mock value so that
 * tests can verify sprint filtering and team capacity display.
 */
const MOCK_CAPACITY_POINTS_PER_MEMBER = initialCapacityPoints;
function getCapacitiesForSprint(sprintId: number): ApiTeamCapacity[] {
    // Only consider memberships belonging to the requested sprint.
    const sprintMemberships = memberships.filter(
        (membership) => membership.sprint === sprintId
    );

    // Find teams that have at least one member in this sprint.
    const teamIds = new Set(
        sprintMemberships.map((membership) => membership.team)
    );

    return teams
        .filter((team) => team.is_active && teamIds.has(team.id))
        .map((team) => {
            const teamMembershipCount = sprintMemberships.filter(
                (membership) => membership.team === team.id
            ).length;

            const calculated =
                teamMembershipCount * MOCK_CAPACITY_POINTS_PER_MEMBER;
            const refined =
                refinedCapacities.get(`${team.id}-${sprintId}`) ?? null;

            return {
                team: team.id,
                team_name: team.name,
                capacity_points: refined ?? calculated,
                calculated_capacity_points: calculated,
                refined_capacity_points: refined,
            };
        });
}

/**
 * Reset mock data before each test to avoid test state leaking
 * between individual test cases.
 */
export function resetTeamsApiState() {
    teams = initialTeams.map((team) => ({ ...team }));

    memberships = initialMemberships.map((membership) => ({
        ...membership,
    }));
    refinedCapacities = new Map();
    // Like the backend migration: every team starts in every test sprint.
    teamSprints = new Set(
        teams.flatMap((team) =>
            testSprints.map((sprint) => `${team.id}-${sprint.id}`)
        )
    );
    nextTeamId = createTestId();
    nextMembershipId = createTestId();
}

/**
 * Gives a team a refined capacity before the page loads.
 */
export function setRefinedCapacityForTest(
    teamId: number,
    sprintId: number,
    points: number
) {
    refinedCapacities.set(`${teamId}-${sprintId}`, points);
}

/**
 * Adds a team that is only part of the given sprints (none by default).
 */
export function addTeamForTest(team: ApiTeam, sprintIds: number[] = []) {
    teams.push({ ...team });
    sprintIds.forEach((sprintId) => teamSprints.add(`${team.id}-${sprintId}`));
}

export function createTeamsHandlers(sprints: ApiSprint[] = testSprints) {
    return [
        // Return available sprints.
        http.get(API_ENDPOINTS.SPRINTS, () => {
            return HttpResponse.json(sprints);
        }),

        // Return active teams (?active=true), the teams of one sprint
        // (?sprint=), or all teams, also deleted ones.
        http.get(API_ENDPOINTS.TEAMS, ({ request }) => {
            const params = new URL(request.url).searchParams;
            const sprint = params.get("sprint");
            if (sprint) {
                return HttpResponse.json(
                    teams.filter((team) => teamSprints.has(`${team.id}-${sprint}`))
                );
            }
            if (params.get("active") === "true") {
                return HttpResponse.json(
                    teams.filter((team) => team.is_active)
                );
            }
            return HttpResponse.json(teams);
        }),

        // Add an existing team to one sprint. A deleted team becomes
        // active again. No members are added here.
        http.post(
            `${API_ENDPOINTS.TEAMS}:teamId/sprints/`,
            async ({ params, request }) => {
                const teamId = Number(params.teamId);
                const payload = await request.json() as { sprint: number };
                const team = teams.find((item) => item.id === teamId);

                if (!team) {
                    return HttpResponse.json({ detail: "Not found." }, { status: 404 });
                }

                team.is_active = true;
                teamSprints.add(`${teamId}-${payload.sprint}`);

                return HttpResponse.json(
                    { team, members_added: 0 },
                    { status: 201 }
                );
            }
        ),

        // Return available users.
        http.get(API_ENDPOINTS.USERS, () => {
            return HttpResponse.json(users);
        }),

        // Return memberships, optionally filtered by user and sprint.
        http.get("/api/memberships/", ({ request }) => {
            const url = new URL(request.url);
            const user = url.searchParams.get("user");
            const sprint = url.searchParams.get("sprint");

            let result = [...memberships];

            if (user) {
                result = result.filter(
                    (membership) => membership.user === Number(user)
                );
            }

            if (sprint) {
                result = result.filter(
                    (membership) => membership.sprint === Number(sprint)
                );
            }

            return HttpResponse.json(result);
        }),

        // Return team capacities for the requested sprint.
        http.get(`${API_ENDPOINTS.TEAMS}capacity/`, ({ request }) => {
            const url = new URL(request.url);
            const sprint = url.searchParams.get("sprint");

            if (!sprint || !Number.isInteger(Number(sprint))) {
                return HttpResponse.json(
                    { detail: "A valid sprint parameter is required." },
                    { status: 400 }
                );
            }

            const sprintId = Number(sprint);

            return HttpResponse.json(
                getCapacitiesForSprint(sprintId)
            );
        }),

        // Every developer is available the whole sprint, unless a test says otherwise.
        http.get(`${API_ENDPOINTS.TEAMS}availability/`, () => {
            return HttpResponse.json(
                users.map((user) => ({ user: user.id, availability_percent: 100 }))
            );
        }),

        // Set (or clear) the refined capacity of a team.
        http.put(
            `${API_ENDPOINTS.TEAMS}:teamId/capacity/`,
            async ({ params, request }) => {
                const teamId = Number(params.teamId);
                const payload = await request.json() as {
                    sprint: number;
                    refined_points: number | null;
                    apply_to: "sprint" | "following";
                };

                // "following" also changes every later sprint.
                const sprintIds = payload.apply_to === "following"
                    ? sprints
                        .filter((sprint) => sprint.id >= payload.sprint)
                        .map((sprint) => sprint.id)
                    : [payload.sprint];

                sprintIds.forEach((sprintId) => {
                    const key = `${teamId}-${sprintId}`;
                    if (payload.refined_points === null) {
                        refinedCapacities.delete(key);
                    } else {
                        refinedCapacities.set(key, payload.refined_points);
                    }
                });

                return HttpResponse.json({
                    sprint: payload.sprint,
                    refined_points: payload.refined_points,
                    apply_to: payload.apply_to,
                });
            }
        ),

        // Create a team.
        http.post(API_ENDPOINTS.TEAMS, async ({ request }) => {
            const payload = await request.json() as {
                name: string;
                description?: string;
                sprint?: number;
                apply_to?: "sprint" | "following";
            };

            const createdTeam: ApiTeam = {
                id: nextTeamId++,
                name: payload.name,
                description: payload.description ?? "",
                is_active: true,
            };

            teams.push(createdTeam);
            // Only in its sprint, or also in the later ones.
            if (payload.sprint !== undefined) {
                sprints
                    .filter((sprint) => payload.apply_to === "following"
                        ? sprint.id >= payload.sprint!
                        : sprint.id === payload.sprint)
                    .forEach((sprint) =>
                        teamSprints.add(`${createdTeam.id}-${sprint.id}`)
                    );
            }

            return HttpResponse.json(createdTeam, { status: 201 });
        }),

        // Update an existing team.
        http.patch(
            `${API_ENDPOINTS.TEAMS}:teamId/`,
            async ({ params, request }) => {
                const teamId = Number(params.teamId);
                const payload = await request.json() as Partial<ApiTeam>;

                const existingTeam = teams.find(
                    (team) => team.id === teamId
                );

                if (!existingTeam) {
                    return HttpResponse.json(
                        { detail: "Team not found." },
                        { status: 404 }
                    );
                }

                Object.assign(existingTeam, payload);

                return HttpResponse.json(existingTeam);
            }
        ),

        // Remove a team (and its memberships) from a sprint, or also
        // from the later sprints with apply_to=following.
        http.delete(
            `${API_ENDPOINTS.TEAMS}:teamId/`,
            ({ params, request }) => {
                const teamId = Number(params.teamId);
                const url = new URL(request.url);
                const sprintId = Number(url.searchParams.get("sprint"));
                const following = url.searchParams.get("apply_to") === "following";
                const removed = (id: number) =>
                    following ? id >= sprintId : id === sprintId;

                sprints
                    .filter((sprint) => removed(sprint.id))
                    .forEach((sprint) =>
                        teamSprints.delete(`${teamId}-${sprint.id}`)
                    );
                memberships = memberships.filter(
                    (membership) =>
                        membership.team !== teamId || !removed(membership.sprint)
                );
                if (![...teamSprints].some((key) => key.startsWith(`${teamId}-`))) {
                    teams = teams.map((team) =>
                        team.id === teamId
                            ? { ...team, is_active: false }
                            : team
                    );
                }

                return new HttpResponse(null, { status: 204 });
            }
        ),

        // Change a membership, e.g. make a developer Scrum Master.
        http.patch("/api/memberships/:membershipId/", async ({ params, request }) => {
            const membershipId = Number(params.membershipId);
            const payload = await request.json() as Partial<ApiMembership>;
            const membership = memberships.find((item) => item.id === membershipId);

            if (!membership) {
                return HttpResponse.json({ detail: "Not found." }, { status: 404 });
            }

            Object.assign(membership, payload);
            return HttpResponse.json(membership);
        }),

        // Create a team membership. "following" also moves or adds the
        // user in the later sprints the team is part of.
        http.post("/api/memberships/", async ({ request }) => {
            const payload = await request.json() as {
                user: number;
                team: number;
                sprint: number;
                apply_to?: "sprint" | "following";
            };

            const createdMembership: ApiMembership = {
                id: nextMembershipId++,
                user: payload.user,
                team: payload.team,
                sprint: payload.sprint,
                role: "DEVELOPER",
            };

            memberships.push(createdMembership);
            if (payload.apply_to === "following") {
                sprints
                    .filter((sprint) =>
                        sprint.id > payload.sprint
                        && teamSprints.has(`${payload.team}-${sprint.id}`)
                    )
                    .forEach((sprint) => {
                        memberships = memberships.filter((membership) =>
                            membership.user !== payload.user
                            || membership.sprint !== sprint.id
                        );
                        memberships.push({
                            ...createdMembership,
                            id: nextMembershipId++,
                            sprint: sprint.id,
                        });
                    });
            }

            return HttpResponse.json(createdMembership, { status: 201 });
        }),

        // Delete a team membership.
        http.delete(
            "/api/memberships/:membershipId/",
            ({ params }) => {
                const membershipId = Number(params.membershipId);

                memberships = memberships.filter(
                    (membership) => membership.id !== membershipId
                );

                return new HttpResponse(null, { status: 204 });
            }
        ),
    ];
}

export const teamsHandlers = createTeamsHandlers();
