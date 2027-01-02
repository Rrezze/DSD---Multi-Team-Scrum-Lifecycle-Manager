import { useEffectEvent, useLayoutEffect } from "react";

/**
 * Runs the action on Esc while `active`, and marks the key as used
 * (preventDefault), so what is behind it (the ticket drawer) stays open.
 */
export default function useEscapeKey(active: boolean, onEscape: () => void) {
    const handleEscape = useEffectEvent(onEscape);

    // A layout effect, so Esc works from the moment the dialog is on the screen
    useLayoutEffect(() => {
        if (!active) return;

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key !== "Escape" || event.defaultPrevented) return;
            event.preventDefault();
            handleEscape();
        };
        document.addEventListener("keydown", handleKeyDown);
        return () => document.removeEventListener("keydown", handleKeyDown);
    }, [active]);
}
