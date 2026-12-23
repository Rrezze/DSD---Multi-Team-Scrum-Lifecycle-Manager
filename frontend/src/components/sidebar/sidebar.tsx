import Button from "../button/Button";
import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../../features/authentication/authContext";
import {
    CalendarCheckIcon,
    ColumnsIcon,
    KanbanIcon,
    ListIcon,
    LogOutIcon,
    SettingsIcon,
    TrendingUpIcon,
    UserCircleIcon,
    UserIcon,
    UsersIcon,
} from "../icons/Icons";
import styles from "./sidebar.module.css";

const navigationItems = [
    {
        label: "Product Backlog",
        path: "/productbacklog",
        icon: <ListIcon size={18} />,
    },
    {
        label: "Sprint Planning",
        path: "/sprints",
        icon: <CalendarCheckIcon size={18} />,
    },
    {
        label: "Team Boards",
        path: "/boards",
        icon: <ColumnsIcon size={18} />,
    },
    {
        label: "Teams",
        path: "/teams",
        icon: <UsersIcon size={18} />,
    },
    {
        label: "Users",
        path: "/users",
        icon: <UserIcon size={18} />,
    },
    {
        label: "Cross-Team Overview",
        path: "/overview",
        icon: <TrendingUpIcon size={18} />,
    },
];

export function Sidebar() {
    const { user, permissions, signOut } = useAuth();
    const navigate = useNavigate();

    function handleLogout() {
        signOut();
        navigate("/login", { replace: true });
    }

    return (
        <aside className={styles.sidebar}>
            <div className={styles["sidebar-top"]}>
                <div className={styles["sidebar-brand"]}>
                    <div className={styles["sidebar-logo"]}>
                        <KanbanIcon size={20} strokeWidth={2} />
                    </div>
                    <div>
                        <strong>Multi-Team Scrum</strong>
                        <span>Lifecycle Manager</span>
                    </div>
                </div>

                {user && (
                    <div className={styles["sidebar-navigation"]}>
                        <nav>
                            {navigationItems
                                .filter((item) => item.path !== "/users" || permissions.canViewUsers)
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

            {user && (
                <div className={styles["sidebar-footer"]}>
                    <Button
                        type="button"
                        variant="secondary"
                        className={styles.footerButton}
                        aria-label="Settings"
                        title="Settings"
                        onClick={() => navigate("/settings")}
                    >
                        <SettingsIcon size={18} className={styles.footerIcon} />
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
                        <LogOutIcon size={18} className={styles.footerIcon} />
                        <span className={styles.footerLabel}>Log out</span>
                    </Button>

                    <div className={styles.footerUser} title={user.name}>
                        <UserCircleIcon size={18} className={styles.footerIcon} />
                        <span className={styles.userName}>{user.name}</span>
                    </div>
                </div>
            )}
        </aside>
    );
}