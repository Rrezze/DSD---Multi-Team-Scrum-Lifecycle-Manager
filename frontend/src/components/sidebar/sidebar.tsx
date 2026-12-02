
import Button from "../button/Button";
import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../../features/authentication/authContext";
import styles from "./sidebar.module.css";

const navigationItems = [
    {
        label: "Product Backlog",
        path: "/productbacklog",
        icon: (
            <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="4" cy="6" r="1" />
                <circle cx="4" cy="12" r="1" />
                <circle cx="4" cy="18" r="1" />
                <path d="M9 6h11M9 12h11M9 18h11" />
            </svg>
        ),
    },
    {
        label: "Sprint Planning",
        path: "/sprints",
        icon: (
            <svg viewBox="0 0 24 24" aria-hidden="true">
                <rect x="3" y="4" width="18" height="17" rx="2" />
                <path d="M8 2v4m8-4v4M3 10h18" />
                <path d="m8 15 2 2 4-4" />
            </svg>
        ),
    },
    {
        label: "Team Boards",
        path: "/boards",
        icon: (
            <svg viewBox="0 0 24 24" aria-hidden="true">
                <rect x="3" y="4" width="18" height="17" rx="2" />
                <path d="M9 4v17m6-17v17M6 8h1m5 0h1m5 0h1" />
            </svg>
        ),
    },
    {
        label: "Teams",
        path: "/teams",
        icon: (
            <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="9" cy="8" r="3" />
                <path d="M3 20v-1a6 6 0 0 1 12 0v1m1-14a3 3 0 0 1 0 6m2 2a5 5 0 0 1 3 4.6V20" />
            </svg>
        ),
    },
    {
        label: "Users",
        path: "/users",
        icon: (
            <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="12" cy="8" r="3.5" />
                <path d="M5 21v-1a7 7 0 0 1 14 0v1" />
            </svg>
        ),
    },
    {
        label: "Cross-Team Overview",
        path: "/overview",
        icon: (
            <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M3 3v18h18m-14-7 4-4 3 3 6-7m-3 0h3v3" />
            </svg>
        ),
    },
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
            {
                <div className={styles["sidebar-top"]}>
                    <div className={styles["sidebar-brand"]}>
                        <div className={styles["sidebar-logo"]}>▥</div>
                        <div>
                            <strong>Multi-Team Scrum</strong>
                            <span>Lifecycle Manager</span>
                        </div>
                    </div>

                    {user && (
                        <div className={styles["sidebar-navigation"]}>
                            <nav>
                                {navigationItems
                                    .filter((item) => item.path !== "/users" || user.role !== "DEVELOPER")
                                    .map((item) => (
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
                </div>
            }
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
