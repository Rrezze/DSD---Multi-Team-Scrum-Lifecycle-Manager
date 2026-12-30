
/**
 * Product Backlog - Type Definitions
 *
 * Contains TypeScript types used by the Product Backlog feature.
 */

/**
 * Supported ticket types in the Scrum Lifecycle Manager.
 */
export type TicketType = "EPIC" | "STORY" | "TASK" | "BUG";

export type PriorityLevel = "HIGH" | "MEDIUM" | "LOW";

export type TicketDetailMode = "view" | "edit" | null;

/**
 * Represents the data required to create a new ticket.
 *
 * Field names follow the backend API contract.
 */
export interface CreateTicketPayload {
    type: TicketType;
    title: string;
    description: string;
    estimate_points?: number;
    parent: number | null;
    priority_level?: PriorityLevel;
    found_in?: number;
}

/**
 * Stores validation errors associated with form fields.
 */
export type TicketFormErrors = Partial<
    Record<"title" | "estimatePoints" | "priorityLevel", string>
>;

/**
 * Request payload used to move one ticket relative to a backlog anchor.
 */
export interface ReorderBacklogTicketPayload {
    ticket_id: number;
    target_ticket_id: number;
    placement: "before" | "after";
}

export interface BacklogTicket {
    id: number;
    type: TicketType;
    title: string;
    description: string;
    estimate_points: number | null;
    parent: number | null;
    parent_title?: string | null;
    parent_type?: TicketType | null;
    completed_in_version?: number | null;
    completed_in_version_name?: string | null;
    found_in?: number | null;   
    found_in_name?: string | null;
    priority: number;
    priority_level?: PriorityLevel | null;
    status: string;
    sprint: number | null;
    assignees: number[];
    assignee_names?: string[];
    teams: number[];
    created_by: number;
    created_by_name?: string;
    created_at: string;
    updated_at: string;
}
/**
 * Data that can be updated when editing an existing ticket.
 */
export interface UpdateTicketPayload {
    type?: TicketType;
    title?: string;
    description?: string;
    estimate_points?: number | null;
    status?: string;
    parent?: number | null;
    sprint?: number | null;
    teams?: number[];
    priority_level?: PriorityLevel;
    found_in?: number | null;
}