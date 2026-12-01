export const MAX_BACKLOG_TITLE_CHARACTERS = 70;

export function truncateBacklogTitle(
    title: string,
    maxCharacters = MAX_BACKLOG_TITLE_CHARACTERS
): string {
    const characters = Array.from(title);
    if (characters.length <= maxCharacters) {
        return title;
    }

    return `${characters.slice(0, maxCharacters - 1).join("")}…`;
}
