import { backlogTickets } from "../../productBacklog/tests/productBacklog.fixtures";

export const sharedTicket = {
    ...backlogTickets[0], sprint: 5, teams: [1, 2], status: "IN_QA",
};

export const overviewTickets = [
    sharedTicket,
    { ...sharedTicket, id: 2, teams: [1], status: "DONE", estimate_points: 3 },
    { ...sharedTicket, id: 3, teams: [], status: "TODO", estimate_points: 8 },
    { ...sharedTicket, id: 4, teams: [2], status: "TODO", estimate_points: 2 },
    { ...sharedTicket, id: 5, teams: [2], estimate_points: null },
];
