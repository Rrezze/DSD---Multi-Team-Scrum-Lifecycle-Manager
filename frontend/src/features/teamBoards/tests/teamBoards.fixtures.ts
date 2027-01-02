import { UserRole, type ApiUser } from "../../users/usersTypes";
import type { ApiSprint } from "../../sprintPlanning/sprintPlanningTypes";
import type { ApiMembership, ApiTeamCapacity } from "../../teams/teamsApi";
import type { ApiTeam } from "../../teams/teamsTypes";
import type { ApiBoardTicket } from "../teamBoardsTypes";

export const teamsFixture: ApiTeam[] = [
    { id: 10, name: "Platform", description: "Platform services", is_active: true },
    { id: 20, name: "QA", description: "Quality engineering", is_active: true },
    { id: 30, name: "Archived", description: "Inactive team", is_active: false },
];

export const sprintsFixture: ApiSprint[] = [
    {
        id: 5,
        name: "Sprint 5",
        start_date: "2026-11-16",
        end_date: "2026-11-29",
        goal: "Complete platform improvements",
        status: "Active",
    },
    {
        id: 4,
        name: "Sprint 4",
        start_date: "2026-11-02",
        end_date: "2026-11-15",
        goal: "Improve service visibility",
        status: "Finished",
    },
];

export const usersFixture: ApiUser[] = [
    {
        id: 101,
        username: "emma.rivera",
        email: "emma@example.test",
        first_name: "Emma",
        last_name: "Rivera",
        role: UserRole.DEVELOPER,
        is_active: true,
    },
    {
        id: 102,
        username: "sofia.park",
        email: "sofia@example.test",
        first_name: "Sofia",
        last_name: "Park",
        role: UserRole.DEVELOPER,
        is_active: true,
    },
    {
        id: 103,
        username: "maya.chen",
        email: "maya@example.test",
        first_name: "Maya",
        last_name: "Chen",
        role: UserRole.DEVELOPER,
        is_active: true,
    },
    {
        id: 104,
        username: "jacob.lee",
        email: "jacob@example.test",
        first_name: "Jacob",
        last_name: "Lee",
        role: UserRole.DEVELOPER,
        is_active: true,
    },
    {
        id: 105,
        username: "owen.brooks",
        email: "owen@example.test",
        first_name: "Owen",
        last_name: "Brooks",
        role: UserRole.DEVELOPER,
        is_active: true,
    },
    {
        id: 106,
        username: "ava.patel",
        email: "ava@example.test",
        first_name: "Ava",
        last_name: "Patel",
        role: UserRole.DEVELOPER,
        is_active: true,
    },
];

export const membershipsFixture: ApiMembership[] = [
    { id: 1, user: 101, team: 10, sprint: 5, role: "DEVELOPER" },
    { id: 2, user: 102, team: 10, sprint: 5, role: "DEVELOPER" },
    { id: 3, user: 103, team: 10, sprint: 5, role: "SCRUM_MASTER" },
    { id: 4, user: 104, team: 10, sprint: 5, role: "DEVELOPER" },
    { id: 5, user: 105, team: 10, sprint: 5, role: "DEVELOPER" },
    { id: 6, user: 105, team: 20, sprint: 5, role: "DEVELOPER" },
    { id: 7, user: 106, team: 20, sprint: 5, role: "DEVELOPER" },
    { id: 8, user: 103, team: 10, sprint: 4, role: "DEVELOPER" },
];

export const capacitiesFixture: ApiTeamCapacity[] = [
    { team: 10, team_name: "Platform", capacity_points: 37 },
    { team: 20, team_name: "QA", capacity_points: 28 },
];

function createTicket(
    ticket: Pick<
        ApiBoardTicket,
        | "id"
        | "type"
        | "title"
        | "estimate_points"
        | "status"
        | "sprint"
        | "assignees"
        | "teams"
    > & Partial<Pick<ApiBoardTicket, "parent" | "parent_title" | "parent_type" | "priority_level">>
): ApiBoardTicket {
    return {
        description: `${ticket.title} description`,
        parent: null,
        priority: ticket.id,
        priority_level: "MEDIUM",
        created_by: 1,
        created_at: "2026-11-01T10:00:00Z",
        updated_at: "2026-11-01T10:00:00Z",
        ...ticket,
    };
}

export const ticketsFixture: ApiBoardTicket[] = [
    createTicket({
        id: 233,
        type: "BUG",
        title: "Fix token refresh error",
        estimate_points: 3,
        status: "TODO",
        sprint: 5,
        assignees: [101],
        teams: [10],
        priority_level: "HIGH",
    }),
    createTicket({
        id: 229,
        type: "STORY",
        title: "Add audit trail to admin actions",
        estimate_points: 3,
        status: "TODO",
        sprint: 5,
        assignees: [102],
        teams: [10],
        priority_level: "MEDIUM",
    }),
    createTicket({
        id: 241,
        type: "STORY",
        title: "Implement SSO authentication flow",
        parent: 250,
        parent_title: "Consolidate platform services",
        parent_type: "EPIC",
        estimate_points: 8,
        status: "IN_PROGRESS",
        sprint: 5,
        assignees: [103],
        teams: [10],
        priority_level: "LOW",
    }),
    createTicket({
        id: 230,
        type: "TASK",
        title: "Rotate service credentials",
        estimate_points: 2,
        status: "WAITING_FOR_QA",
        sprint: 5,
        assignees: [104],
        teams: [10],
    }),
    createTicket({
        id: 238,
        type: "TASK",
        title: "Improve API rate limiting",
        estimate_points: 5,
        status: "IN_QA",
        sprint: 5,
        assignees: [105],
        teams: [10, 20],
    }),
    createTicket({
        id: 245,
        type: "BUG",
        title: "Verify password reset email",
        estimate_points: 3,
        status: "TODO",
        sprint: 5,
        assignees: [106],
        teams: [20],
    }),
    createTicket({
        id: 250,
        type: "EPIC",
        title: "Consolidate platform services",
        estimate_points: null,
        status: "TODO",
        sprint: 5,
        assignees: [101, 102],
        teams: [10],
    }),
    createTicket({
        id: 251,
        type: "TASK",
        title: "Review deployment checklist",
        estimate_points: null,
        status: "TODO",
        sprint: 5,
        assignees: [],
        teams: [10],
    }),
    createTicket({
        id: 201,
        type: "STORY",
        title: "Add service health dashboard",
        estimate_points: 8,
        status: "DONE",
        sprint: 4,
        assignees: [103],
        teams: [10],
    }),
    createTicket({
        id: 215,
        type: "TASK",
        title: "Document deployment runbook",
        estimate_points: 5,
        status: "DONE",
        sprint: 4,
        assignees: [101],
        teams: [10],
    }),
];
