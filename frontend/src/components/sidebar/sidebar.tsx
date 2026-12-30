import { useState } from "react";
import Button from "../button/Button";
import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../../features/authentication/authContext";
import {
    CalendarCheckIcon,
    ColumnsIcon,
    KanbanIcon,
    ListIcon,
    LogOutIcon,
    PanelCloseIcon,
    PanelOpenIcon,
    SettingsIcon,
    TrendingUpIcon,
    UserCircleIcon,
    UserIcon,
    UsersIcon,
} from "../icons/Icons";
import styles from "./sidebar.module.css";

const navigationItems = [
    {
        label: "Cross-Team Overview",
        path: "/overview",
        icon: <TrendingUpIcon size={18} />,
    },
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
];

interface SidebarProps {
    isOpen: boolean;
    onToggle: () => void;
}

export function Sidebar({ isOpen, onToggle }: SidebarProps) {
    const { user, permissions, signOut } = useAuth();
    const navigate = useNavigate();
    // While collapsed, hovering the button shows the full menu over the page.
    const [isPeeking, setIsPeeking] = useState(false);
    const toggleLabel = isOpen ? "Collapse menu" : "Keep menu open";

    function handleToggle() {
        setIsPeeking(false);
        // Calls the parent's toggle function, which must update the isOpen prop.
        onToggle();
    }

    function handleLogout() {
        signOut();
        navigate("/login", { replace: true });
    }

    return (
        <aside
            className={`${styles.sidebar} ${isPeeking && !isOpen ? styles.peeking : ""}`}
            // Stop peeking when the cursor leaves the sidenav
            onMouseLeave={() => setIsPeeking(false)}
        >
            <div className={styles["sidebar-top"]}>
                <div className={styles["sidebar-brand"]}>
                    <button
                        type="button"
                        className={styles["sidebar-toggle"]}
                        aria-expanded={isOpen}
                        aria-label={toggleLabel}
                        title={toggleLabel}
                        onClick={handleToggle}
                        // Peeking allowed only when navbar is closed
                        onMouseEnter={() => setIsPeeking(!isOpen)}
                    >
                        {isOpen ? <PanelCloseIcon size={18} /> : <PanelOpenIcon size={18} />}
                    </button>
                    {/* Replaces the button on small screens, where the menu is always icons only. */}
                    <div className={styles["sidebar-logo"]}>
                        <KanbanIcon size={20} strokeWidth={2} />
                    </div>
                    <div className={styles["sidebar-title"]}>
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
                                        title={item.label}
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