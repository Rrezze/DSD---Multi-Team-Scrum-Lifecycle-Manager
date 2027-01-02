import { createContext, useContext, useLayoutEffect } from "react";

// Does nothing outside MainLayout, for example when a test renders one page.
export const SidebarTuckContext = createContext<(isTucked: boolean) => void>(() => {});

/**
 * Collapses the sidebar while a page needs its space, then brings back the
 * status the user had chosen. Also when the page is left.
 */
export function useTuckedSidebar(isTucked: boolean) {
    const setIsTucked = useContext(SidebarTuckContext);

    useLayoutEffect(() => {
        if (!isTucked) return;
        setIsTucked(true);
        return () => setIsTucked(false);
    }, [isTucked, setIsTucked]);
}
