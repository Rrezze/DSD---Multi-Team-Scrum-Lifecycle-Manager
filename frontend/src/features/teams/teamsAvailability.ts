/**
 * A Developer's availability in a sprint, e.g. "80%", or "–" if unknown
 * (TEAM-8). Only a percentage is shown per person: capacity in points is
 * only shown per team.
 */
export function formatAvailability(
    availability: Map<number, number> | undefined,
    userId: number
): string {
    const percent = availability?.get(userId);
    return percent === undefined ? "–" : `${percent}%`;
}