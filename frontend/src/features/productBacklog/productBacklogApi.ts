import apiClient from "../../services/apiClient";
import type { ApiErrorResponse } from "../../types/apiTypes";
import { getApiErrorMessage } from "../../utils/apiErrorHandler";
import type {
    CreateTicketPayload,
    UpdateTicketPayload,
    BacklogTicket,
    ReorderBacklogTicketPayload,
    PriorityLevel,
} from "./productBacklogTypes";
import API_ENDPOINTS from "../../constants/apiEndPoints";

export async function createTicket(
    ticketData: CreateTicketPayload
): Promise<void> {
    const response = await apiClient.request(API_ENDPOINTS.TICKETS, {
        method: "POST",
        body: JSON.stringify(ticketData),
    });

    const responseText = await response.text();

    let data: ApiErrorResponse = {};

    try {
        data = responseText
            ? JSON.parse(responseText) as ApiErrorResponse
            : {};
    } catch {
        // Ignore invalid JSON responses.
    }

    if (!response.ok) {
        throw new Error(
            getApiErrorMessage(data, response.status)
        );
    }
}

interface BacklogTicketFilters {
    search?: string;
    type?: string;
    status?: string;
    team?: string;
    priority_level?: PriorityLevel | string;
    sprint?: number;
    done?: boolean;
}

export async function getBacklogTickets(
    filters: BacklogTicketFilters = {}
): Promise<BacklogTicket[]> {
    const params = new URLSearchParams();

    if (filters.search?.trim()) {
        params.set("search", filters.search.trim());
    }

    if (filters.type) {
        params.set("type", filters.type);
    }

    if (filters.status) {
        params.set("status", filters.status);
    }

    if (filters.priority_level) {
        params.set("priority_level", filters.priority_level);
    }

    if (filters.team) {
        params.set("team", filters.team);
    }
    if (filters.sprint !== undefined) {
        params.set("sprint", String(filters.sprint));
    }
    if (filters.done !== undefined) {
        params.set("done", String(filters.done));
    }

    const queryString = params.toString();

    const endpoint = queryString
        ? `${API_ENDPOINTS.TICKETS}?${queryString}`
        : API_ENDPOINTS.TICKETS;

    const response = await apiClient.request(endpoint, {
        method: "GET",
    });

    const responseText = await response.text();

    let data: unknown = [];

    try {
        data = responseText ? JSON.parse(responseText) : [];
    } catch {
        if (response.ok) {
            throw new Error("Invalid response received from the server.");
        }
    }

    if (!response.ok) {
        throw new Error(
            getApiErrorMessage(
                data as ApiErrorResponse,
                response.status
            )
        );
    }

    if (!Array.isArray(data)) {
        throw new Error("Invalid backlog tickets response.");
    }

    return (data as BacklogTicket[]).sort(
        (a, b) => a.priority - b.priority
    );
}

/** The ticket was deleted, probably by someone else. */
export class TicketNotFoundError extends Error { }

export async function getTicketDetail(
    ticketId: number
): Promise<BacklogTicket> {
    const response = await apiClient.request(
        API_ENDPOINTS.TICKET_DETAIL(ticketId),
        {
            method: "GET",
        }
    );

    const responseText = await response.text();

    let data: unknown = null;

    try {
        data = responseText ? JSON.parse(responseText) : null;
    } catch {
        if (response.ok) {
            throw new Error("Invalid response received from the server.");
        }
    }

    if (!response.ok) {
        const message = getApiErrorMessage(
            data as ApiErrorResponse,
            response.status
        );
        throw response.status === 404
            ? new TicketNotFoundError(`${message} It may have been deleted.`)
            : new Error(message);
    }

    if (!data || typeof data !== "object" || !("id" in data)) {
        throw new Error("Invalid ticket details response.");
    }

    return data as BacklogTicket;
}




export async function reorderBacklogTicket(
    ticketId: number,
    targetTicketId: number,
    placement: ReorderBacklogTicketPayload["placement"]
): Promise<BacklogTicket[]> {
    const payload: ReorderBacklogTicketPayload = {
        ticket_id: ticketId,
        target_ticket_id: targetTicketId,
        placement,
    };

    const response = await apiClient.request(
        API_ENDPOINTS.TICKETS_REORDER,
        {
            method: "POST",
            body: JSON.stringify(payload),
        }
    );

    const responseText = await response.text();

    let data: unknown = null;

    try {
        data = responseText ? JSON.parse(responseText) : null;
    } catch {
        if (response.ok) {
            throw new Error("Invalid response received from the server.");
        }
    }

    if (!response.ok) {
        throw new Error(
            getApiErrorMessage(
                data as ApiErrorResponse,
                response.status
            )
        );
    }

    if (!Array.isArray(data)) {
        throw new Error("Invalid reordered backlog response.");
    }

    return data as BacklogTicket[];
}

/*
 * Updates an existing ticket
 */
export async function updateTicket(
    ticketId: number,
    ticketData: UpdateTicketPayload
): Promise<BacklogTicket> {
    const response = await apiClient.request(
        API_ENDPOINTS.TICKET_DETAIL(ticketId),
        {
            method: "PATCH",
            body: JSON.stringify(ticketData),
        }
    );

    const responseText = await response.text();

    let data: unknown = null;

    try {
        data = responseText ? JSON.parse(responseText) : null;
    } catch {
        if (response.ok) {
            throw new Error("Invalid response received from the server.");
        }
    }

    if (!response.ok) {
        throw new Error(
            getApiErrorMessage(
                data as ApiErrorResponse,
                response.status
            )
        );
    }

    if (!data || typeof data !== "object" || !("id" in data)) {
        throw new Error("Invalid updated ticket response.");
    }

    return data as BacklogTicket;
}

export async function deleteTicket(ticketId: number): Promise<void> {
    const response = await apiClient.request(
        API_ENDPOINTS.TICKET_DETAIL(ticketId),
        { method: "DELETE" }
    );

    if (!response.ok) {
        const data = await response.json().catch(() => null);
        throw new Error(getApiErrorMessage(data ?? {}, response.status));
    }
}
