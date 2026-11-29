import { Outlet } from "react-router-dom";
import { Sidebar } from "../../components/sidebar/sidebar";
// import { useAuth } from "../../features/authentication/authContext";
import styles from "./mainLayout.module.css";

// const roleNames = {
//     PRODUCT_OWNER: "Product Owner",
//     DEVELOPER: "Developer",
//     ENGINEERING_MANAGER: "Engineering Manager",
// };

export function MainLayout() {
    // const { user } = useAuth();
    return (
        <div className={styles["app-layout"]}>
            <header aria-label="Workspace" className={styles["app-header"]}>
    <span className={styles["app-title"]}>
        Multi-Team Scrum Lifecycle Manager
    </span>
</header>
            {/* <header aria-label="Workspace" className={styles["app-header"]}>
                <span className={styles["app-title"]}>Multi-Team Scrum Lifecycle Manager</span>
                {user && <div className={styles.account}>
                    <span>{user.name} · {roleNames[user.role]}</span>
                </div>}
            </header> */}
            <Sidebar />
            <div className={styles.workspace}>
                <main className={styles["page-content"]}>
                    <Outlet />
                </main>
            </div>
        </div>
    );
}
