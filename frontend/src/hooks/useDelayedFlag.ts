import { useEffect, useState } from "react";

/**
 * True only once `active` has stayed true for `delayMs`, so a loading text
 * shows only when loading is slow and fast loads don't flash.
 */
export default function useDelayedFlag(active: boolean, delayMs = 400) {
    const [show, setShow] = useState(false);

    useEffect(() => {
        if (!active) return;
        const timeoutId = window.setTimeout(() => setShow(true), delayMs);
        return () => {
            window.clearTimeout(timeoutId);
            setShow(false);
        };
    }, [active, delayMs]);

    return active && show;
}