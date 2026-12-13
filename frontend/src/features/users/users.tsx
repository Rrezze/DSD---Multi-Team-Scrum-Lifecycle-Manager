import { useCallback, useEffect, useRef, useState } from "react";

import { useAuth } from "../authentication/authContext";
import Button from "../../components/button/Button";
import { getAbsences, getUsers, type UserFilters } from "./usersApi";
import CreateUser from "./components/createUser/createUser";
import UserTable from "./components/userTable/userTable";
import ViewUser from "./components/viewUser/viewUser";
import {
    getLocalDateValue,
    getUserName,
    toUnavailabilityPeriod,
    toUser,
    type ApiUser,
    type User,
    type UserRole,
} from "./usersTypes";
import styles from "./users.module.css";
import { UsersIcon } from "../../components/icons/Icons";
import useDelayedFlag from "../../hooks/useDelayedFlag";

// Wait a moment after the last key press before searching.
const SEARCH_DELAY_MS = 300;

export default function Users() {
    const { user: sessionUser, permissions } = useAuth();
    const [users, setUsers] = useState<User[]>([]);
    const [isLoadingUsers, setIsLoadingUsers] = useState(true);
    const showUsersLoading = useDelayedFlag(isLoadingUsers);
    const [userFetchError, setUserFetchError] = useState("");
    const [isLoadingAbsences, setIsLoadingAbsences] = useState(false);
    const [absenceFetchError, setAbsenceFetchError] = useState("");
    const [selectedUserId, setSelectedUserId] = useState<number | null>(null);
    const [searchTerm, setSearchTerm] = useState("");
    const [debouncedSearch, setDebouncedSearch] = useState("");
    const [selectedRole, setSelectedRole] = useState<UserRole | "">("");
    const [isFiltering, setIsFiltering] = useState(false);
    const [totalMembers, setTotalMembers] = useState(0);
    const hasLoadedUsers = useRef(false);
    const latestRequest = useRef(0);

    const fetchAbsencesForUsers = useCallback(async (usersToLoad: User[]) => {
        setIsLoadingAbsences(true);
        setAbsenceFetchError("");

        // One request for all users instead of one per user.
        try {
            // The table only shows periods that haven't ended yet.
            const absences = await getAbsences(
                usersToLoad.map((user) => user.id),
                getLocalDateValue()
            );
            const loadedIds = new Set(usersToLoad.map((user) => user.id));

            setUsers((currentUsers) =>
                currentUsers.map((currentUser) =>
                    loadedIds.has(currentUser.id)
                        ? {
                            ...currentUser,
                            unavailabilities: absences
                                .filter((absence) => absence.user === currentUser.id)
                                .map(toUnavailabilityPeriod),
                            upcomingLoaded: true,
                        }
                        : currentUser
                )
            );
        } catch {
            setAbsenceFetchError("Failed to load absences.");
        } finally {
            setIsLoadingAbsences(false);
        }
    }, []);

    const fetchUsers = useCallback(async (filters: UserFilters) => {
        const requestId = ++latestRequest.current;
        // The first load replaces the table, later ones keep it on screen.
        if (hasLoadedUsers.current) {
            setIsFiltering(true);
        } else {
            setIsLoadingUsers(true);
        }
        setUserFetchError("");
        setAbsenceFetchError("");
        try {
            const data = await getUsers(filters);
            // An older search finished after a newer one started.
            if (requestId !== latestRequest.current) return;
            const loadedUsers = data.map(toUser);
            setUsers(loadedUsers);
            if (!filters.search && !filters.role) {
                setTotalMembers(loadedUsers.length);
            }
            hasLoadedUsers.current = true;
            await fetchAbsencesForUsers(loadedUsers);
        } catch (error) {
            if (requestId !== latestRequest.current) return;
            setUserFetchError(
                error instanceof Error ? error.message : "Failed to load users."
            );
        } finally {
            if (requestId === latestRequest.current) {
                setIsLoadingUsers(false);
                setIsFiltering(false);
            }
        }
    }, [fetchAbsencesForUsers]);

    const currentFilters: UserFilters = {
        search: debouncedSearch,
        role: selectedRole || undefined,
    };

    useEffect(() => {
        const timer = setTimeout(
            () => setDebouncedSearch(searchTerm.trim()),
            SEARCH_DELAY_MS
        );
        return () => clearTimeout(timer);
    }, [searchTerm]);

    useEffect(() => {
        void fetchUsers({
            search: debouncedSearch,
            role: selectedRole || undefined,
        });
    }, [fetchUsers, debouncedSearch, selectedRole]);

    const selectedUser =
        users.find((user) => user.id === selectedUserId) ?? null;
    const handleUserCreated = (apiUser: ApiUser) => {
        const createdUser = {
            ...toUser(apiUser),
            unavailabilitiesLoaded: true,
            upcomingLoaded: true,
        };
        setTotalMembers((count) => count + 1);
        setUsers((currentUsers) =>
            [...currentUsers, createdUser].sort((first, second) =>
                first.username.localeCompare(second.username)
            )
        );
    };

    const handleUserChange = (updatedUser: User) => {
        setUsers((currentUsers) =>
            currentUsers.map((user) =>
                user.id === updatedUser.id
                    ? updatedUser
                    : user
            )
        );
    };

    // Fresh details from GET /api/users/:id/, the periods are kept.
    const handleUserDetailsLoaded = (apiUser: ApiUser) => {
        setUsers((currentUsers) =>
            currentUsers.map((user) =>
                user.id === apiUser.id
                    ? { ...user, ...apiUser, name: getUserName(apiUser) }
                    : user
            )
        );
    };

    const handleUserDeleted = (userId: number) => {
        setTotalMembers((count) => Math.max(count - 1, 0));
        setUsers((currentUsers) =>
            currentUsers.filter((user) => user.id !== userId)
        );
    };

    return (
        <main className={styles.page}>
            <div className={styles.pageHeader}>
                <div className="page-title">
                    <h1>Users</h1>
                    <p className="page-description">
                        Manage users, their roles, and availability.
                    </p>
                </div>

                <div className={styles.headerRhs}>
                    {permissions.canCreateUsers &&
                        <CreateUser onCreated={handleUserCreated} />}


                    <div
                        className={styles.memberSummaryCard}
                        aria-labelledby="member-summary-title"
                    >
                        <span className={styles.memberSummaryIcon} aria-hidden="true">
                            <UsersIcon size={22} />
                        </span>
                        <div>
                            <h2
                                id="member-summary-title"
                                className={styles.memberSummaryTitle}
                            >
                                Total members
                            </h2>
                            <p className={styles.memberSummaryDetails}>
                                <strong>{isLoadingUsers ? "–" : totalMembers}</strong>
                            </p>
                        </div>
                    </div>
                </div>
            </div>

            {absenceFetchError && (
                <div role="alert">
                    <p>{absenceFetchError}</p>
                    <Button
                        type="button"
                        variant="secondary"
                        disabled={isLoadingAbsences}
                        onClick={() =>
                            void fetchAbsencesForUsers(
                                users.filter((user) => !user.upcomingLoaded)
                            )
                        }
                    >
                        {isLoadingAbsences ? "Retrying..." : "Retry absences"}
                    </Button>
                </div>
            )}

            {isLoadingUsers ? (
                showUsersLoading ? <p>Loading users...</p> : null
            ) : userFetchError ? (
                <div role="alert">
                    <p>{userFetchError}</p>
                    <Button
                        type="button"
                        variant="secondary"
                        onClick={() => void fetchUsers(currentFilters)}
                    >
                        Retry
                    </Button>
                </div>
            ) : (
                <UserTable
                    users={users}
                    searchTerm={searchTerm}
                    selectedRole={selectedRole}
                    isFiltering={isFiltering}
                    onSearchChange={setSearchTerm}
                    onRoleChange={setSelectedRole}
                    canManageUsers={permissions.canManageUsers}
                    currentUserId={sessionUser?.id ?? null}
                    onUserClick={(user) => setSelectedUserId(user.id)}
                    onUserDelete={handleUserDeleted}
                />
            )}

            <ViewUser
                user={selectedUser}
                canManageUsers={permissions.canManageUsers}
                currentUserId={sessionUser?.id ?? null}
                onClose={() => setSelectedUserId(null)}
                onUserChange={handleUserChange}
                onUserDetailsLoaded={handleUserDetailsLoaded}
                onUserDelete={handleUserDeleted}
            />
        </main>
    );
}
