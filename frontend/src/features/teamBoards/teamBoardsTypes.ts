import type { PriorityLevel } from "../productBacklog/productBacklogTypes";

export type BoardTicketStatus =
    | "TODO"
    | "IN_PROGRESS"
    | "WAITING_FOR_QA"
    | "IN_QA"
    | "DONE";

export type BoardTicketType = "EPIC" | "BUG" | "STORY" | "TASK";
export type BoardPriorityLevel = PriorityLevel;

export interface ApiBoardTicket {
    id: number;
    type: BoardTicketType;
    title: string;
    description: string;
    estimate_points: number | null;
    parent: number | null;
    parent_title?: string | null;
    parent_type?: BoardTicketType | null;
    priority: number;
    priority_level?: BoardPriorityLevel | null;
    status: BoardTicketStatus;
    sprint: number | null;
    completed_in_version?: number | null;
    completed_in_version_name?: string | null;
    found_in?: number | null;
    found_in_name?: string | null;
    assignees: number[];
    teams: number[];
    created_by: number;
    created_by_name?: string;
    created_at: string;
    updated_at: string;
    // in how many ended sprints the ticket was left unfinished
    carried_over_count?: number;
    // only for a ticket that left a finished sprint unfinished: it comes
    // with the status and teams it had at the end of that sprint
    from_history?: boolean;
    moved_to_sprint?: number | null;
}

export interface BoardTicket {
    id: number;
    type: BoardTicketType;
    title: string;
    description: string;
    estimatePoints: number | null;
    parent: number | null;
    completedInVersionName?: string | null;
    foundIn?: number | null;
    foundInName?: string | null;
    parentTitle: string | null;
    parentType: BoardTicketType | null;
    priority_level?: BoardPriorityLevel | null;
    assigneeIds: number[];
    assigneeNames: string[];
    assignee: string;
    teamIds: number[];
    teamNames: string[];
    createdByName?: string;
    status: BoardTicketStatus;
    carriedOverCount: number;
    fromHistory: boolean;
    movedToSprintId: number | null;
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
    state: "Planning" | "Active" | "Finished";
}
