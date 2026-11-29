
import Button from "../button/Button";
import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../../features/authentication/authContext";
import styles from "./sidebar.module.css";

const navigationItems = [
  
    { label: "Product Backlog", path: "/productbacklog", icon: "☷" },
    { label: "Sprint Planning", path: "/sprints", icon: "▣" },
    { label: "Team Boards", path: "/boards", icon: "◫" },
    { label: "Teams", path: "/teams", icon: "♧" },
    { label: "Users", path: "/users", icon: "♧" },
    { label: "Cross-Team Overview", path: "/overview", icon: "◇" }
];

export function Sidebar() {
    const { user, signOut } = useAuth();
    const navigate = useNavigate();

    function handleLogout() {
        signOut();
        navigate("/login", { replace: true });
    }

    return (
        <aside className={styles.sidebar}>
            <div className={styles["sidebar-brand"]}>
                <div className={styles["sidebar-logo"]}>▥</div>
                <div>
                    <strong>ScrumFlow</strong>
                    <span>Lifecycle Manager</span>
                </div>
            </div>

            {user && (
                <div className={styles["sidebar-navigation"]}>
                    <span className={styles["sidebar-section-title"]}>WORKSPACE</span>

                    <nav>
                        {navigationItems.map((item) => (
                            <NavLink
                                key={item.path}
                                to={item.path}
                                aria-label={item.label}
                                end={item.path === "/"}
                                className={({ isActive }) =>
                                    `${styles["sidebar-link"]} ${isActive ? styles.active : ""}`
                                }
                            >
                                <span className={styles["sidebar-link-icon"]}>{item.icon}</span>
                                <span>{item.label}</span>
                            </NavLink>
                        ))}
                    </nav>
                </div>
            )}
            {user && (
    <div className={styles["sidebar-footer"]}>
        <Button
            type="button"
            variant="secondary"
            className={styles.footerButton}
            aria-label="Settings"
            title="Settings"
            // disabled
        >
            <svg className={styles.footerIcon} viewBox="0 0 24 24" aria-hidden="true">
                <path d="m10 3-.5 2-2 .9-1.9-.6-2 3.4 1.5 1.5v2.6L3.6 14.3l2 3.4 1.9-.6 2 .9.5 2h4l.5-2 2-.9 1.9.6 2-3.4-1.5-1.5v-2.6l1.5-1.5-2-3.4-1.9.6-2-.9-.5-2z" />
                <circle cx="12" cy="11.5" r="3" />
            </svg>
            <span className={styles.footerLabel}>Settings</span>
        </Button>

        <Button
            type="button"
            variant="secondary"
            className={styles.footerButton}
            onClick={handleLogout}
            aria-label="Log out"
            title="Log out"
        >
            <svg className={styles.footerIcon} viewBox="0 0 24 24" aria-hidden="true">
                <path d="M10 4H5v16h5M9 12h12m-4-4 4 4-4 4" />
            </svg>
            <span className={styles.footerLabel}>Log out</span>
        </Button>

        <div className={styles.footerUser} title={user.name}>
            <svg className={styles.footerIcon} viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="12" cy="12" r="10" />
                <circle cx="12" cy="9" r="3" />
                <path d="M5.5 19a7 7 0 0 1 13 0" />
            </svg>
            <span className={styles.userName}>{user.name}</span>
        </div>
    </div>
)}
            {/* {user && (
                <div className={styles["sidebar-footer"]}>
                    <Button type="button" variant="secondary" className={styles.logout}
                        onClick={handleLogout} aria-label="Log out" title="Log out">
                        <span aria-hidden="true">↪</span>
                        <span className={styles.logoutLabel}>Log out</span>
                    </Button>
                </div>
            )} */}
        </aside>
    );
}
