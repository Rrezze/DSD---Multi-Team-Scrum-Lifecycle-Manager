export type BoardTicketStatus =
    | "TODO"
    | "IN_PROGRESS"
    | "WAITING_FOR_QA"
    | "IN_QA"
    | "DONE";

export type BoardTicketType = "EPIC" | "BUG" | "STORY" | "TASK";
export type BoardPriorityLevel = "HIGH" | "MEDIUM" | "LOW";

export interface ApiBoardTicket {
    id: number;
    type: BoardTicketType;
    title: string;
    description: string;
    estimate_points: number | null;
    parent: number | null;
    priority: number;
    priority_level: BoardPriorityLevel;
    status: BoardTicketStatus;
    sprint: number | null;
    assignees: number[];
    teams: number[];
    created_by: number;
    created_at: string;
    updated_at: string;
}

export interface BoardTicket {
    id: number;
    type: BoardTicketType;
    title: string;
    description: string;
    estimatePoints: number | null;
    parent: number | null;
    parentTitle: string | null;
    parentType: BoardTicketType | null;
    assigneeIds: number[];
    assigneeNames: string[];
    assignee: string;
    teamIds: number[];
    teamNames: string[];
    status: BoardTicketStatus;
}

export interface BoardTeam {
    id: number;
    name: string;
    availablePoints: number;
}

export interface BoardSprint {
    id: number;
    name: string;
    startDate: string;
    endDate: string;
    durationDays: number;
    state: "PLANNING" | "ACTIVE" | "COMPLETED";
}
