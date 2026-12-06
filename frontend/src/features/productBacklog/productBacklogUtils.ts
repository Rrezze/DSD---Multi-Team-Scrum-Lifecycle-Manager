export {
    MAX_TICKET_TITLE_CHARACTERS as MAX_BACKLOG_TITLE_CHARACTERS,
    truncateTicketTitle as truncateBacklogTitle,
} from "../../components/ticketCard/ticketCard";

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
