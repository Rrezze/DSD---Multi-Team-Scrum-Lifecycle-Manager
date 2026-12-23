/**
 * Counts the backend calls the user is waiting for, so one shared spinner
 * (ActionSpinner) can show for all of them.
 */

let pendingCount = 0;
const listeners = new Set<() => void>();

function changePendingCount(change: number) {
    pendingCount += change;
    listeners.forEach((listener) => listener());
}

/** Shows the spinner until the promise ends. Returns the same result or error. */
export function trackAction<T>(action: Promise<T>): Promise<T> {
    changePendingCount(1);
    return action.finally(() => {
        // Ends a moment later, so the spinner doesn't blink between two
        // calls in a row (e.g. create a team, then add its members).
        window.setTimeout(() => changePendingCount(-1), 50);
    });
}

export function subscribeToActions(listener: () => void) {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

export function hasPendingActions() {
    return pendingCount > 0;
}