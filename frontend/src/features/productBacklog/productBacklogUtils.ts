import type { PriorityLevel, TicketType } from "./productBacklogTypes";

export const MAX_BACKLOG_TITLE_CHARACTERS = 40;

export const TICKET_TYPE_OPTIONS: { value: TicketType; label: string }[] = [
    { value: "EPIC", label: "Epic" },
    { value: "STORY", label: "Story" },
    { value: "TASK", label: "Task" },
    { value: "BUG", label: "Bug" },
];

export const TICKET_STATUS_OPTIONS: { value: string; label: string }[] = [
    { value: "TODO", label: "To Do" },
    { value: "IN_PROGRESS", label: "In Progress" },
    { value: "WAITING_FOR_QA", label: "Waiting for QA" },
    { value: "IN_QA", label: "In QA" },
];

/** The name of a status as the user reads it, e.g. "In QA" for IN_QA. */
export function getStatusLabel(status: string): string {
    if (status === "DONE") return "Done";
    return TICKET_STATUS_OPTIONS.find(({ value }) => value === status)?.label ?? status;
}

export const PRIORITY_LEVEL_OPTIONS: { value: PriorityLevel; label: string }[] = [
    { value: "HIGH", label: "High" },
    { value: "MEDIUM", label: "Medium" },
    { value: "LOW", label: "Low" },
];

/** The archive shows the Done tickets, the backlog all the others. */
export function belongsToView(ticket: { status: string }, archiveMode: boolean): boolean {
    return (ticket.status === "DONE") === archiveMode;
}

export function getAllowedParentTypes(type: TicketType): TicketType[] {
    if (type === "STORY") return ["EPIC"];
    if (type === "TASK" || type === "BUG") return ["EPIC", "STORY"];
    return [];
}

export function truncateBacklogTitle(
    title: string,
    maxCharacters = MAX_BACKLOG_TITLE_CHARACTERS
): string {
    const characters = Array.from(title);
    if (characters.length <= maxCharacters) {
        return title;
    }

    return `${characters
        .slice(0, Math.max(0, maxCharacters))
        .join("")}...`;
}

export function reorderBacklogTicketsToDropIndex<T>(
    tickets: T[],
    oldIndex: number,
    newIndex: number
): { tickets: T[]; placement: "before" | "after" } | null {
    if (
        oldIndex < 0 ||
        oldIndex >= tickets.length ||
        newIndex < 0 ||
        newIndex >= tickets.length ||
        oldIndex === newIndex
    ) {
        return null;
    }

    const reorderedTickets = [...tickets];
    const [movedTicket] = reorderedTickets.splice(oldIndex, 1);
    if (movedTicket === undefined) return null;

    reorderedTickets.splice(newIndex, 0, movedTicket);
    return {
        tickets: reorderedTickets,
        placement: oldIndex < newIndex ? "after" : "before",
    };
}
