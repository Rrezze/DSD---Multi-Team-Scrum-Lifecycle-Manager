export type BoardTicketStatus =
    | "TODO"
    | "IN_PROGRESS"
    | "WAITING_FOR_QA"
    | "IN_QA"
    | "DONE";

export type BoardTicketType = "BUG" | "STORY" | "TASK";

export interface BoardTicket {
    id: number;
    sprintId: number;
    type: BoardTicketType;
    title: string;
    estimatePoints: number;
    assignee: string;
    teamNames: string[];
    status: BoardTicketStatus;
}

export interface BoardTeam {
    id: string;
    name: string;
    availablePoints: number;
}

export interface BoardSprint {
    id: number;
    name: string;
    startDate: string;
    endDate: string;
    state: "ACTIVE" | "COMPLETED";
}
