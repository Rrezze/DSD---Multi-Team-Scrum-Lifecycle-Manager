import { useState } from "react";
import { Outlet } from "react-router-dom";
import { Sidebar } from "../../components/sidebar/sidebar";
import { useAuth } from "../../features/authentication/authContext";
import { SidebarTuckContext } from "./sidebarContext";
import styles from "./mainLayout.module.css";

const SIDEBAR_STORAGE_KEY = "scrumflow.sidebar";

// Initial sidebar status: open, unless it was saved as collapsed.
// Navbar keeps the same status after a refresh.
function readSidebarOpen() {
    try {
        return sessionStorage.getItem(SIDEBAR_STORAGE_KEY) !== "collapsed";
    } catch {
        return true;
    }
}

// Saves the sidebar status in sessionStorage. It does not change the sidebar.
function saveSidebarOpen(isOpen: boolean) {
    try {
        sessionStorage.setItem(SIDEBAR_STORAGE_KEY, isOpen ? "open" : "collapsed");
    } catch {
        // Without browser storage the sidebar still works, it is just not remembered.
        return;
    }
}

export function MainLayout() {
    const { user } = useAuth();
    const [isSidebarOpen, setIsSidebarOpen] = useState(readSidebarOpen);
    // Collapsed by a page that needs the space. Not saved: it's not the user's choice.
    const [isSidebarTucked, setIsSidebarTucked] = useState(false);
    const isSidebarShown = isSidebarOpen && !isSidebarTucked;

    function toggleSidebar() {
        // Next sidebar status
        const nextIsOpen = !isSidebarShown;
        // New status is applied at the next render.
        setIsSidebarOpen(nextIsOpen);
        setIsSidebarTucked(false);
        // Saves the new status in the session storage
        saveSidebarOpen(nextIsOpen);
    }

    // Logged-out pages (the login screen) take the whole window, no sidebar.
    if (!user) {
        return <Outlet />;
    }

    return (
        <div className={`${styles["app-layout"]} ${isSidebarShown ? "" : styles.collapsed}`}>
            <Sidebar isOpen={isSidebarShown} onToggle={toggleSidebar} />
            <div className={styles.workspace}>
                <main className={styles["page-content"]}>
                    <SidebarTuckContext value={setIsSidebarTucked}>
                        <Outlet />
                    </SidebarTuckContext>
                </main>
            </div>
        </div>
    );
}
