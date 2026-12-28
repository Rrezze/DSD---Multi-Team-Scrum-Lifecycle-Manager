import type { ApiTeam } from "../teamsTypes";
import type { ApiMembership, ApiTeamCapacity } from "../teamsApi";
import type { ApiSprint } from "../../sprintPlanning/sprintPlanningTypes";
import { UserRole } from "../../users/usersTypes";

export const TEST_SPRINT_ID = 1;
export const testSprints: ApiSprint[] = [
    {
        id: TEST_SPRINT_ID,
        name: "Sprint 1",
        start_date: "2026-11-02",
        end_date: "2026-11-15",
        goal: "",
        status: "Active",
    },
    {
        id: TEST_SPRINT_ID + 1,
        name: "Sprint 2",
        start_date: "2026-11-16",
        end_date: "2026-11-29",
        goal: "",
        status: "Planning",
    },
];

export const createTestId = () =>
    Math.floor(Math.random() * 1_000_000) + 1;

export const createTestTeam = (id: number): ApiTeam => ({
    id,
    name: `Test Team ${crypto.randomUUID()}`,
    description: `Description ${crypto.randomUUID()}`,
    is_active: true,
});

export const createTestUser = (id: number) => ({
    id,
    username: `developer-${crypto.randomUUID()}`,
    email: `${crypto.randomUUID()}@example.test`,
    first_name: "Developer",
    last_name: crypto.randomUUID(),
    role: UserRole.DEVELOPER,
    is_active: true,
});

export const teamOne = createTestTeam(createTestId());
export const teamTwo = createTestTeam(createTestId());

export const developerOne = createTestUser(createTestId());
export const developerTwo = createTestUser(createTestId());

export const inactiveDeveloper = {
    ...createTestUser(createTestId()),
    is_active: false,
};

export const developerName = (user: typeof developerOne) =>
    `${user.first_name} ${user.last_name}`;

export const initialTeams: ApiTeam[] = [teamOne, teamTwo];

// Not in initialTeams: tests add them with addTeamForTest, e.g. as teams
// that can be added to a sprint (one active, one deleted).
export const otherTeam = createTestTeam(createTestId());
export const deletedTeam = { ...createTestTeam(createTestId()), is_active: false };

export const users = [
    developerOne,
    developerTwo,
    inactiveDeveloper,
];

export const initialCapacityPoints = createTestId() % 50 + 1;
export const initialMemberships: ApiMembership[] = [
    {
        id: createTestId(),
        user: developerOne.id,
        team: teamOne.id,
        sprint: TEST_SPRINT_ID,
        role: "DEVELOPER",
    },
    {
        id: createTestId(),
        user: developerTwo.id,
        team: teamOne.id,
        sprint: TEST_SPRINT_ID + 1,
        role: "DEVELOPER",
    },
];

export const initialCapacities: ApiTeamCapacity[] = [
    {
        team: teamTwo.id,
        team_name: teamTwo.name,
        capacity_points: 0,
    },
    {
        team: teamOne.id,
        team_name: teamOne.name,
        capacity_points: initialCapacityPoints,
    },
];
