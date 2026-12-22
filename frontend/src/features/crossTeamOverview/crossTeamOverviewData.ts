import type { SharedTicket, SprintOverview } from "./crossTeamOverviewTypes";

// Local examples for the UI until the overview endpoint is connected.
const teams = [
    { id: 1, name: "Platform", done: 0, planned: 21, capacity: 30 },
    { id: 2, name: "Integration", done: 14, planned: 22, capacity: 28 },
    { id: 3, name: "Data & Analytics", done: 6, planned: 18, capacity: 24 },
    { id: 4, name: "QA", done: 4, planned: 12, capacity: 20 },
    { id: 5, name: "Mobile", done: 20, planned: 41, capacity: 60 },
];

const tickets: SharedTicket[] = [
    {
        id: 238, type: "TASK", title: "Improve API rate limiting",
        description: "Verify rate limits on shared API endpoints.",
        teams: [1, 4], status: "IN_QA", estimate_points: 5,
    },
    {
        id: 247, type: "BUG", title: "Fix retries of failed webhooks",
        description: "Retry failed deliveries without sending duplicate events.",
        teams: [2, 4], status: "WAITING_FOR_QA", estimate_points: 2,
    },
    {
        id: 249, type: "STORY", title: "Collect app usage events",
        description: "Record usage events from the mobile app.",
        teams: [3, 5], status: "IN_PROGRESS", estimate_points: 5,
    },
    {
        id: 252, type: "STORY", title: "Export usage report",
        description: "Allow users to download a CSV usage report.",
        teams: [3, 5], status: "TODO", estimate_points: 3,
    },
    {
        id: 255, type: "TASK", title: "Offline sync for the mobile app",
        description: "Sync offline changes when connectivity returns.",
        teams: [5, 2], status: "IN_PROGRESS", estimate_points: 5,
    },
];

export const overviewSprints: SprintOverview[] = [
    {
        name: "Sprint 4", dates: "16/11 – 29/11/2026", duration: "2 weeks",
        status: "Finished", done: 86, inProgress: 7, unassigned: 0,
        teams: teams.map(team => ({
            ...team, done: team.planned - (team.id === 1 ? 5 : team.id === 2 ? 2 : 0),
        })),
        tickets: [
            { ...tickets[0], outcome: "Moved to Sprint 5" },
            { ...tickets[1], outcome: "Back to backlog" },
            { ...tickets[2], id: 221, title: "Track session starts", status: "DONE",
                description: "Record the start of each mobile session." },
        ],
    },
    {
        name: "Sprint 5", dates: "30/11 – 13/12/2026", duration: "2 weeks",
        status: "Active", done: 44, inProgress: 31, unassigned: 12,
        teams, tickets,
    },
    {
        name: "Sprint 6", dates: "14/12 – 27/12/2026", duration: "2 weeks",
        status: "Upcoming", done: 0, inProgress: 0, unassigned: 8,
        teams: teams.map(team => ({
            ...team, done: 0, planned: team.id === 5 ? 64 : team.planned,
        })),
        tickets: [],
    },
];
