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

export function getBacklogDropPlacement(
    dropY: number | null,
    targetTop: number,
    targetHeight: number,
    fallback: "before" | "after"
): "before" | "after" {
    if (dropY === null) {
        return fallback;
    }

    return dropY < targetTop + targetHeight / 2 ? "before" : "after";
}
