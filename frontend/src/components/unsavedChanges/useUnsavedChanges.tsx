/**
 * Unsaved Changes
 *
 * Asks for confirmation before an action that would close a form with
 * unsaved changes. The page passes its own actions to `leave`; links to other
 * pages, Back and closing the tab are caught here.
 */

import { useCallback, useEffect, useState } from "react";
import { useBlocker } from "react-router-dom";

import DiscardChanges from "./discardChanges";

// "saving": the changes are on their way to the server
export type FormStatus = "clean" | "dirty" | "saving";

/** Needs the router of the app, so it's only there while something is unsaved. */
function NavigationGuard({ canNavigate }: { canNavigate: boolean }) {
    const blocker = useBlocker(({ currentLocation, nextLocation }) =>
        !canNavigate && currentLocation.pathname !== nextLocation.pathname
    );

    // Reload and closing the tab: only the browser can ask, with its own text.
    useEffect(() => {
        const handleBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
        window.addEventListener("beforeunload", handleBeforeUnload);
        return () => window.removeEventListener("beforeunload", handleBeforeUnload);
    }, []);

    return blocker.state === "blocked" && (
        <DiscardChanges onKeepEditing={blocker.reset} onDiscard={blocker.proceed} />
    );
}

export default function useUnsavedChanges() {
    // Set by the form (onStatusChange)
    const [formStatus, setFormStatus] = useState<FormStatus>("clean");
    // The action that waits for the answer
    const [pendingAction, setPendingAction] = useState<(() => void) | null>(null);

    // Runs the action at once, or after the confirmation. While saving it does
    // nothing: the form closes by itself, or shows the error.
    const leave = useCallback((action: () => void) => {
        if (formStatus === "saving") return;
        if (formStatus === "dirty") setPendingAction(() => action);
        else action();
    }, [formStatus]);

    const discardWarning = (
        <>
            {formStatus !== "clean" && (
                <NavigationGuard canNavigate={formStatus === "saving"} />
            )}
            {pendingAction && (
                <DiscardChanges
                    onKeepEditing={() => setPendingAction(null)}
                    onDiscard={() => {
                        setPendingAction(null);
                        pendingAction();
                    }}
                />
            )}
        </>
    );

    return { leave, setFormStatus, discardWarning };
}
