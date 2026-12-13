export const MAX_BACKLOG_TITLE_CHARACTERS = 40;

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
