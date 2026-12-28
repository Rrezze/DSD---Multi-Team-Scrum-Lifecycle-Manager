import { useSyncExternalStore } from "react";

import useDelayedFlag from "../../hooks/useDelayedFlag";
import { hasPendingActions, subscribeToActions } from "../../services/pendingActions";
import LoadingSpinner from "./loadingSpinner";

/**
 * Covers the page while an action (create, edit, delete, log in...) waits
 * for the backend. Added once in main.tsx, so it works on every page.
 */
export default function ActionSpinner() {
    const isPending = useSyncExternalStore(subscribeToActions, hasPendingActions);
    const showSpinner = useDelayedFlag(isPending);

    return showSpinner ? <LoadingSpinner overlay /> : null;
}