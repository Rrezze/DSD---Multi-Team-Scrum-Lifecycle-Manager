import { Outlet } from "react-router-dom";
import { Sidebar } from "../../components/sidebar/sidebar";
import { useAuth } from "../../features/authentication/authContext";
import styles from "./mainLayout.module.css";

export function MainLayout() {
    const { user } = useAuth();

    // Logged-out pages (the login screen) take the whole window, no sidebar.
    if (!user) {
        return <Outlet />;
    }

    return (
        <div className={styles["app-layout"]}>
            <Sidebar />
            <div className={styles.workspace}>
                <main className={styles["page-content"]}>
                    <Outlet />
                </main>
            </div>
        </div>
    );
}
