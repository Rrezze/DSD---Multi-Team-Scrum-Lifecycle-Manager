import { useState, type KeyboardEvent } from "react";

import {
    canDeleteUser,
    getLocalDateValue,
    getUserRoleLabel,
    isUpcomingPeriod,
    USER_ROLE_OPTIONS,
    UserRole,
    type UnavailabilityPeriod,
    type User,
} from "../../usersTypes";
import DeleteUser from "../deleteUser/deleteUser";
import styles from "./userTable.module.css";
import { CalendarIcon, CloseIcon, SearchIcon } from "../../../../components/icons/Icons";

interface UserTableProps {
    users: User[];
    canManageUsers: boolean;
    currentUserId: number | null;
    onUserClick: (user: User) => void;
    onUserDelete: (userId: number) => void;
}

const roleClassNames: Record<UserRole, string> = {
    [UserRole.PRODUCT_OWNER]: "productOwner",
    [UserRole.DEVELOPER]: "developer",
    [UserRole.ENGINEERING_MANAGER]: "engineeringManager",
};

const millisecondsPerDay = 24 * 60 * 60 * 1000;

// Full days of the full-day periods and hours of the partial-day ones.
function getUnavailabilitySummary(periods: UnavailabilityPeriod[]) {
    let days = 0;
    let hours = 0;
    for (const period of periods) {
        if (period.hours !== null) {
            hours += period.hours;
            continue;
        }
        const start = Date.parse(`${period.startDate}T00:00:00Z`);
        const end = Date.parse(`${period.endDate}T00:00:00Z`);
        days += Math.floor((end - start) / millisecondsPerDay) + 1;
    }

    const parts = [];
    if (days > 0) parts.push(`${days} ${days === 1 ? "day" : "days"}`);
    if (hours > 0) parts.push(`${hours} ${hours === 1 ? "hour" : "hours"}`);
    return parts.join(", ");
}

export default function UserTable({
    users,
    canManageUsers,
    currentUserId,
    onUserClick,
    onUserDelete,
}: UserTableProps) {
    const today = getLocalDateValue();
    const [searchTerm, setSearchTerm] = useState("");
    const [selectedRole, setSelectedRole] = useState<UserRole | "">("");
    const searchValue = searchTerm.trim().toLowerCase();
    const filteredUsers = [...users]
        .sort((first, second) => first.id - second.id)
        .filter((user) =>
            (user.name.toLowerCase().includes(searchValue) ||
                user.username.toLowerCase().includes(searchValue) ||
                user.email.toLowerCase().includes(searchValue) ||
                getUserRoleLabel(user.role).toLowerCase().includes(searchValue)) &&
            (!selectedRole || user.role === selectedRole)
        );

    const handleRowKeyDown = (
        event: KeyboardEvent<HTMLTableRowElement>,
        user: User
    ) => {
        if (event.target !== event.currentTarget) return;

        if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            onUserClick(user);
        }
    };

    return (
        <div className={styles.userTable}>
            <div className={styles.toolbar}>
                <div className={styles.searchContainer}>
                    <span aria-hidden="true">
                        <SearchIcon size={16} />
                    </span>
                    <input
                        type="text"
                        className={styles.searchInput}
                        placeholder="Search users..."
                        value={searchTerm}
                        onChange={(event) => setSearchTerm(event.target.value)}
                        aria-label="Search users"
                    />
                    {searchTerm && (
                        <button
                            type="button"
                            className={styles.clearSearchButton}
                            onClick={() => setSearchTerm("")}
                            aria-label="Clear search"
                        >
                            <CloseIcon size={16} />
                        </button>
                    )}
                </div>

                <div className={styles.filterGroup}>
                    <label htmlFor="user-role-filter">Role</label>
                    <select
                        id="user-role-filter"
                        value={selectedRole}
                        onChange={(event) => {
                            const nextRole = USER_ROLE_OPTIONS.find(
                                (option) => option.value === event.target.value
                            );
                            setSelectedRole(nextRole?.value ?? "");
                        }}
                    >
                        <option value="">All Roles</option>
                        {USER_ROLE_OPTIONS.map((option) => (
                            <option key={option.value} value={option.value}>
                                {option.label}
                            </option>
                        ))}
                    </select>
                </div>
            </div>

            {filteredUsers.length === 0 ? (
                <div className={styles.emptyState}>
                    {users.length === 0
                        ? "No users have been added yet."
                        : "No users match these filters."}
                </div>
            ) : (
                <div className={styles.tableContainer}>
                    <table className={styles.table}>
                        <thead>
                            <tr>
                                <th scope="col">NAME</th>
                                <th scope="col">USERNAME</th>
                                <th scope="col">ROLE</th>
                                <th scope="col">UNAVAILABILITY</th>
                                {canManageUsers && <th scope="col">ACTIONS</th>}
                            </tr>
                        </thead>
                        <tbody>
                            {filteredUsers.map((user) => {
                                // Only periods that haven't ended yet are counted here.
                                const upcomingPeriods = user.unavailabilities.filter(
                                    (period) => isUpcomingPeriod(period, today)
                                );

                                return (
                                    <tr
                                        key={user.id}
                                        className={styles.clickableRow}
                                        tabIndex={0}
                                        aria-label={`View ${user.name}`}
                                        onClick={() => onUserClick(user)}
                                        onKeyDown={(event) => handleRowKeyDown(event, user)}
                                    >
                                        <td className={styles.nameCell} title={user.name}>
                                            {user.name}
                                        </td>
                                        <td title={user.username}>
                                            {user.username}
                                        </td>
                                        <td>
                                            <span
                                                className={`${styles.roleBadge} ${styles[roleClassNames[user.role]]}`}
                                            >
                                                {getUserRoleLabel(user.role)}
                                            </span>
                                        </td>
                                        <td>
                                            {upcomingPeriods.length > 0 ? (
                                                <span className={styles.periodCount}>
                                                    <CalendarIcon size={12} />
                                                    {upcomingPeriods.length}{" "}
                                                    {upcomingPeriods.length === 1 ? "period" : "periods"}{" "}
                                                    ({getUnavailabilitySummary(upcomingPeriods)})
                                                </span>
                                            ) : (
                                                "—"
                                            )}
                                        </td>
                                        {canManageUsers && (
                                            <td>
                                                {canDeleteUser(user, currentUserId) && (
                                                    <DeleteUser
                                                        user={user}
                                                        onDeleted={onUserDelete}
                                                    />
                                                )}
                                            </td>
                                        )}
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}
