import { useEffect, useRef } from "react";

// Switching often between windows doesn't reload every time
const MIN_GAP_MS = 30_000;

/**
 * Reloads a page's data every `intervalMs` and when the user comes back to the
 * tab or window, but not twice in 30 seconds, nor in the first 30 of the page.
 * Skipped while the page is hidden, while `paused`, or while the last reload is
 * still running.
 */
export default function useAutoReload(
    reload: () => Promise<unknown>,
    { intervalMs, paused = false }: { intervalMs: number; paused?: boolean }
) {
    // The latest values, so a new filter or dialog doesn't restart the interval
    const latest = useRef({ reload, paused });
    useEffect(() => {
        latest.current = { reload, paused };
    });

    useEffect(() => {
        let isRunning = false;
        // The page has just loaded its data
        let lastRun = Date.now();
        const run = async () => {
            if (isRunning || latest.current.paused || document.visibilityState !== "visible") return;
            if (Date.now() - lastRun < MIN_GAP_MS) return;
            lastRun = Date.now();
            isRunning = true;
            try {
                await latest.current.reload();
            } catch {
                // The page keeps the data it has: the next reload tries again.
            } finally {
                isRunning = false;
            }
        };
        const onEvent = () => void run();

        const intervalId = window.setInterval(onEvent, intervalMs);
        window.addEventListener("focus", onEvent);
        // Switching back to this browser tab doesn't always fire "focus".
        document.addEventListener("visibilitychange", onEvent);
        return () => {
            window.clearInterval(intervalId);
            window.removeEventListener("focus", onEvent);
            document.removeEventListener("visibilitychange", onEvent);
        };
    }, [intervalMs]);
}
