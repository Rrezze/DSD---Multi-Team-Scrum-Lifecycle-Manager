import API_ENDPOINTS from "../../constants/apiEndPoints";
import apiClient from "../../services/apiClient";
import type { ApiErrorResponse } from "../../types/apiTypes";
import { getApiErrorMessage } from "../../utils/apiErrorHandler";
import type {
    ApiBoardTicket,
    BoardPriorityLevel,
    BoardTicketStatus,
    BoardTicketType,
} from "./teamBoardsTypes";

export interface UpdateTeamBoardTicketPayload {
    type: BoardTicketType;
    priority_level?: BoardPriorityLevel;
    status: BoardTicketStatus;
    title: string;
    description: string;
    estimate_points: number | null;
    parent: number | null;
    assignees: number[];
    teams: number[];
    found_in?: number | null;
}

const ticketTypes = ["EPIC", "STORY", "TASK", "BUG"] as const satisfies readonly BoardTicketType[];
const priorityLevels = ["HIGH", "MEDIUM", "LOW"] as const satisfies readonly BoardPriorityLevel[];
const ticketStatuses = [
    "TODO",
    "IN_PROGRESS",
    "WAITING_FOR_QA",
    "IN_QA",
    "DONE",
] as const satisfies readonly BoardTicketStatus[];

function isOneOf<const T extends readonly string[]>(
    value: unknown,
    options: T
): value is T[number] {
    return typeof value === "string" && options.some((option) => option === value);
}

async function readResponseData(response: Response): Promise<unknown> {
    const responseText = await response.text();

    try {
        return responseText ? JSON.parse(responseText) as unknown : null;
    } catch {
        if (response.ok) {
            throw new Error("Invalid response received from the server.");
        }
        return null;
    }
}

function throwForError(data: unknown, response: Response): void {
    if (!response.ok) {
        const errorData = data && typeof data === "object"
            ? data as ApiErrorResponse
            : {};
        throw new Error(getApiErrorMessage(errorData, response.status));
    }
}

function isNumberArray(value: unknown): value is number[] {
    return Array.isArray(value) && value.every((item) => typeof item === "number");
}

function isApiBoardTicket(value: unknown): value is ApiBoardTicket {
    if (!value || typeof value !== "object") return false;
    const ticket = value as Record<string, unknown>;

    return typeof ticket.id === "number"
        && isOneOf(ticket.type, ticketTypes)
        && typeof ticket.title === "string"
        && typeof ticket.description === "string"
        && (typeof ticket.estimate_points === "number" || ticket.estimate_points === null)
        && (typeof ticket.parent === "number" || ticket.parent === null)
        && typeof ticket.priority === "number"
        && (ticket.priority_level === undefined
            || ticket.priority_level === null
            || isOneOf(ticket.priority_level, priorityLevels))
        && isOneOf(ticket.status, ticketStatuses)
        && (typeof ticket.sprint === "number" || ticket.sprint === null)
        && (ticket.completed_in_version === undefined
            || typeof ticket.completed_in_version === "number"
            || ticket.completed_in_version === null)
        && (ticket.found_in === undefined
            || typeof ticket.found_in === "number"
            || ticket.found_in === null)
        && isNumberArray(ticket.assignees)
        && isNumberArray(ticket.teams)
        && typeof ticket.created_by === "number"
        && typeof ticket.created_at === "string"
        && typeof ticket.updated_at === "string";
}

/** The warning when a team has too many tickets running (SPR-9), or "" if it doesn't. */
export async function getRunningWarning(
    teamId: number,
    sprintId: number
): Promise<string> {
    const params = new URLSearchParams({
        team: String(teamId),
        sprint: String(sprintId),
    });
    const response = await apiClient.request(
        `${API_ENDPOINTS.TEAMS}running/?${params.toString()}`,
        { method: "GET" }
    );
    const data = await readResponseData(response);
    throwForError(data, response);

    const [running] = data as { warning: string }[];
    return running?.warning ?? "";
}

export async function getTeamBoardTickets(
    teamId: number,
    sprintId: number
): Promise<ApiBoardTicket[]> {
    const params = new URLSearchParams({
        team: String(teamId),
        sprint: String(sprintId),
    });
    const response = await apiClient.request(
        `${API_ENDPOINTS.TICKETS}?${params.toString()}`,
        { method: "GET" }
    );
    const data = await readResponseData(response);
    throwForError(data, response);

    if (!Array.isArray(data) || !data.every(isApiBoardTicket)) {
        throw new Error("Invalid team board tickets response.");
    }

    return data;
}

export async function getTeamBoardTicket(
    ticketId: number
): Promise<ApiBoardTicket> {
    const response = await apiClient.request(
        API_ENDPOINTS.TICKET_DETAIL(ticketId),
        { method: "GET" }
    );
    const data = await readResponseData(response);
    throwForError(data, response);

    if (!isApiBoardTicket(data) || data.id !== ticketId) {
        throw new Error("Invalid team board ticket response.");
    }

    return data;
}

export async function updateTeamBoardTicketStatus(
    ticketId: number,
    status: BoardTicketStatus
): Promise<ApiBoardTicket> {
    const response = await apiClient.request(
        API_ENDPOINTS.TICKET_DETAIL(ticketId),
        {
            method: "PATCH",
            body: JSON.stringify({ status }),
        }
    );
    const data = await readResponseData(response);
    throwForError(data, response);

    if (!isApiBoardTicket(data) || data.id !== ticketId) {
        throw new Error("Invalid updated team board ticket response.");
    }

    return data;
}

export async function updateTeamBoardTicket(
    ticketId: number,
    payload: UpdateTeamBoardTicketPayload
): Promise<ApiBoardTicket> {
    const response = await apiClient.request(
        API_ENDPOINTS.TICKET_DETAIL(ticketId),
        {
            method: "PATCH",
            body: JSON.stringify(payload),
        }
    );
    const data = await readResponseData(response);
    throwForError(data, response);

    if (!isApiBoardTicket(data)) {
        throw new Error("Invalid updated team board ticket response.");
    }

    return data;
}

export async function deleteTeamBoardTicket(ticketId: number): Promise<void> {
    const response = await apiClient.request(
        API_ENDPOINTS.TICKET_DETAIL(ticketId),
        { method: "DELETE" }
    );
    const data = await readResponseData(response);
    throwForError(data, response);
}
