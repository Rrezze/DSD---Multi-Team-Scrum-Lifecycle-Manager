
/**
 * Teams Overview Page

 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { DndContext, DragOverlay, type DragEndEvent, type DragStartEvent } from "@dnd-kit/core";

import TeamList from "./components/teamList/teamList";
import TeamDetails from "./components/teamDetails/teamDetails";
import CreateTeam from "./components/createTeam/createTeam";
import AddTeamToSprint from "./components/addTeamToSprint/addTeamToSprint";
import EditTeam from "./components/editTeam/editTeam";
import AddMembers from "./components/addMembers/addMembers";
import ApplyToDialog from "./components/applyToDialog/applyToDialog";
import DeleteTeamDialog from "./components/deleteTeamDialog/deleteTeamDialog";
import MyTeam from "./components/myTeam/myTeam";
import RefineCapacityDialog from "./components/refineCapacityDialog/refineCapacityDialog";

import MemberPool from "../../components/memberPool/memberPool";
import Notification from "../../components/notification/notification";
import Button from "../../components/button/Button";
import useDelayedFlag from "../../hooks/useDelayedFlag";

import {
    getTeams,
    addTeamToSprint,
    getMemberships,
    getTeamCapacities,
    getAvailability,
    createTeam,
    createMembership,
    deleteMembership,
    updateTeam,
    deleteTeam,
    setRefinedCapacity,
    updateMembership,
} from "./teamsApi";
import type { ApiMembership, ApiTeamCapacity, ApplyTo } from "./teamsApi";
import type { ApiTeam, Team, TeamMember } from "./teamsTypes";
import { getSprints } from "../sprintPlanning/sprintPlanningApi";
import type { ApiSprint } from "../sprintPlanning/sprintPlanningTypes";
import { formatSprintDate } from "../sprintPlanning/sprintPlanningUtils";

import type { User } from "../../types/userTypes";
import { useAuth } from "../authentication/authContext";

import { getUsers } from "../users/usersApi";
import {
    getUserName,
    toUser,
    UserRole,
    type ApiUser,
    type User as ViewedUser,
} from "../users/usersTypes";
import ViewUser from "../users/components/viewUser/viewUser";

import styles from "./teams.module.css";
type NotificationType = "success" | "error" | "warning" | "info";

interface TeamsNotification {
    type: NotificationType;
    message: string;
    durationMs?: number;
}

/**
 * Capacity fields of a team, from the backend capacity response.
 */
function capacityFields(capacity: ApiTeamCapacity | undefined) {
    return {
        capacityPoints: capacity?.capacity_points,
        calculatedCapacityPoints: capacity?.calculated_capacity_points,
        refinedCapacityPoints: capacity?.refined_capacity_points ?? null,
    };
}

/**
 * TEAM-11: adding or removing members doesn't change a refined capacity,
 * only the calculated one. Warning shown in the "only this sprint?" dialog.
 */
function refinedCapacityWarning(
    refinedPoints: number | null | undefined,
    change: ReactNode
): ReactNode {
    if (refinedPoints == null) return undefined;
    return (
        <>
            This team has a refined capacity of <strong>{refinedPoints} PTS</strong>.
            It stays the same after {change}; only the calculated capacity changes.
        </>
    );
}

// The capacity notices are longer than the others, so they stay twice as long.
const CAPACITY_NOTICE_DURATION_MS = 10_000;

/** Notification after the change, with both capacities (TEAM-11). */
function refinedCapacityNotice(
    done: string,
    refinedPoints: number,
    calculatedPoints: number | undefined,
    canAdjust: boolean
): string {
    return `${done} Capacity stays at the refined ${refinedPoints} PTS `
        + `(calculated: ${calculatedPoints ?? 0} PTS).`
        + (canAdjust ? " Use the pencil icon to change it." : "");
}

/**
 * Converts the backend team response into the structure
 * expected by the Teams page components.
 *
 * Membership information will be populated separately
 * when we connect the Membership API.
 */
function mapApiTeamToTeam(apiTeam: ApiTeam): Team {
    return {
        id: apiTeam.id,
        name: apiTeam.name,
        description: apiTeam.description,
        memberCount: 0,
        members: [],
    };
}

// How often the Teams page reloads its data from the backend, so changes
// made by other people (or on other pages) show up without a refresh.
const RELOAD_INTERVAL_MS = 30_000;

/**
 * Converts the backend ApiUser into the shared User
 * structure expected by the Teams components.
 */
function mapApiUserToUser(apiUser: ApiUser): User {
    const fullName = `${apiUser.first_name} ${apiUser.last_name}`.trim();

    return {
        id: apiUser.id,
        // first_name and last_name are optional, so fall back to the username.
        name: fullName || apiUser.username,
        email: apiUser.email,
        role: apiUser.role,
    };
}

function mapMembershipsToTeamMembers(
    memberships: ApiMembership[],
    users: User[]
): TeamMember[] {
    const usersById = new Map(users.map((user) => [user.id, user]));

    return memberships.flatMap((membership) => {
        const user = usersById.get(membership.user);
        if (user) {
            return [{ user, membershipId: membership.id, role: membership.role }];
        }
        // A Developer deleted after the sprint isn't in the users list
        // anymore, but stays in the teams of past sprints (TEAM-5a).
        if (membership.user_is_active === false && membership.user_name) {
            return [{
                user: {
                    id: membership.user,
                    name: `${membership.user_name} (deleted)`,
                    email: membership.user_email ?? "",
                    role: UserRole.DEVELOPER,
                },
                membershipId: membership.id,
                role: membership.role,
            }];
        }
        return [];
    });
}


/**
 * The sprint the page opens with: the active one, otherwise the next
 * one that hasn't started, otherwise the most recent one.
 */
function defaultSprint(sprints: ApiSprint[]): ApiSprint | undefined {
    return sprints.find((sprint) => sprint.status === "Active")
        ?? sprints.find((sprint) => sprint.status === "Planning")
        ?? sprints[sprints.length - 1];
}

/**
 * Names for the apply_to question: "Sara", "Sara and Marco",
 * "Sara, Marco and Luca", or "5 developers" when there are many.
 */
function formatNames(users: User[]): string {
    const names = users.map((user) => user.name);
    if (names.length > 3) return `${names.length} developers`;
    if (names.length <= 1) return names[0] ?? "";
    return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

export default function Teams() {
    const { user: sessionUser, permissions } = useAuth();
    const canManageTeams = permissions.canManageTeams;

    // Stores teams retrieved from the backend.
    const [teams, setTeams] = useState<Team[]>([]);
    const [sprints, setSprints] = useState<ApiSprint[]>([]);
    const [selectedSprintId, setSelectedSprintId] = useState<number | null>(null);
    const [isSprintsLoading, setIsSprintsLoading] = useState(true);
    const [isSprintListLoaded, setIsSprintListLoaded] = useState(false);
    const [isSprintPickerOpen, setIsSprintPickerOpen] = useState(false);
    const [sprintSearch, setSprintSearch] = useState("");
    const sprintPickerRef = useRef<HTMLDivElement>(null);

    // Tracks whether the initial team request is still running.
    const [isLoading, setIsLoading] = useState(true);

    // True while another sprint is loading: the previous sprint stays on
    // the page (locked) until the new data arrives, so nothing flashes.
    const [isSwitchingSprint, setIsSwitchingSprint] = useState(false);
    const showSwitchingDim = useDelayedFlag(isSwitchingSprint);

    // Stores all application users.
    const [users, setUsers] = useState<User[]>([]);
    const [activeUser, setActiveUser] = useState<User | null>(null);

    // The same developers as the backend returns them (username, first and
    // last name...), for the View User modal the Scrum Master opens.
    const [apiUsers, setApiUsers] = useState<ApiUser[]>([]);
    // Team member the Scrum Master opened in View User.
    const [viewedUser, setViewedUser] = useState<ViewedUser | null>(null);

    // Each Developer's availability in the selected sprint, in % (TEAM-8).
    const [availability, setAvailability] = useState<Map<number, number>>(new Map());

    const [selectedTeamId, setSelectedTeamId] = useState<number | null>(null);

    // Controls whether the Create Team modal is visible.
    const [isCreateTeamOpen, setIsCreateTeamOpen] = useState(false);

    // Teams that can be added to the selected sprint (the ones not in it,
    // also deleted ones). null while the Add Team to Sprint modal is closed.
    const [addableTeams, setAddableTeams] = useState<ApiTeam[] | null>(null);

    // Stores the team currently being edited.
    const [editingTeam, setEditingTeam] = useState<Team | null>(null);

        // Team waiting for delete confirmation in the modal.
    const [deletingTeam, setDeletingTeam] = useState<Team | null>(null);
    const [isDeletingTeam, setIsDeletingTeam] = useState(false);

    // Stores the team for which the Team Details Add Members modal is open.
    const [addingMembersTeam, setAddingMembersTeam] = useState<Team | null>(null);

    // Stores the team for which the Refine Capacity dialog is open.
    const [refiningTeam, setRefiningTeam] = useState<Team | null>(null);

    const [applyToQuestion, setApplyToQuestion] = useState<{
        title: ReactNode;
        warning?: ReactNode;
        resolve: (applyTo: ApplyTo | null) => void;
    } | null>(null);

    // Ask the user and wait for the answer. warning is shown under the question.
    const askApplyTo = (title: ReactNode, warning?: ReactNode) =>
        new Promise<ApplyTo | null>((resolve) => {
            setApplyToQuestion({ title, warning, resolve });
        });

    const answerApplyTo = (applyTo: ApplyTo | null) => {
        applyToQuestion?.resolve(applyTo);
        setApplyToQuestion(null);
    };

    // Stores the notification currently displayed on the Teams page.
    const [notification, setNotification] =
        useState<TeamsNotification | null>(null);

    useEffect(() => {
        const handlePointerDown = (event: MouseEvent) => {
            if (!sprintPickerRef.current?.contains(event.target as Node)) {
                setIsSprintPickerOpen(false);
            }
        };
        document.addEventListener("mousedown", handlePointerDown);
        return () => document.removeEventListener("mousedown", handlePointerDown);
    }, []);

    useEffect(() => {
        let cancelled = false;

        async function loadTeamsPage() {
            try {
                // The teams are loaded per sprint, together with their members.
                const [apiUsers, loadedSprints] = await Promise.all([
                    getUsers({ role: UserRole.DEVELOPER }),
                    getSprints(),
                ]);
                if (cancelled) return;

                const mappedUsers = apiUsers
                    .filter((user) => user.is_active)
                    .map(mapApiUserToUser);

                setUsers(mappedUsers);
                setApiUsers(apiUsers);
                setSprints(loadedSprints);
                setSelectedSprintId(defaultSprint(loadedSprints)?.id ?? null);
            } catch (error) {
                if (cancelled) return;
                setNotification({
                    type: "error",
                    message: error instanceof Error
                        ? error.message
                        : "Failed to load Teams data.",
                });
            } finally {
                if (!cancelled) {
                    setIsSprintsLoading(false);
                    setIsSprintListLoaded(true);
                }
            }
        }

        void loadTeamsPage();
        return () => {
            cancelled = true;
        };
    }, []);


    // Reloads the developers and sprints. New data makes the effect below
    // reload the selected sprint's teams, members, capacity and availability,
    // so the page always shows what the backend has.
    const reloadFromBackend = useCallback(async () => {
        try {
            const [apiUsers, loadedSprints] = await Promise.all([
                getUsers({ role: UserRole.DEVELOPER }),
                getSprints(),
            ]);
            setUsers(
                apiUsers.filter((user) => user.is_active).map(mapApiUserToUser)
            );
            setApiUsers(apiUsers);
            setSprints(loadedSprints);
            // If the first load failed, no sprint is selected yet.
            setSelectedSprintId((current) =>
                current ?? defaultSprint(loadedSprints)?.id ?? null
            );
        } catch {
            // Keep showing the current data; the next reload tries again.
        }
    }, []);

    // The sprint whose teams are on the page: reloading the same sprint
    // happens in the background, keeping the teams on the page.
    const loadedSprintIdRef = useRef<number | null>(null);

    useEffect(() => {
        if (!isSprintListLoaded) return;

        let cancelled = false;

        async function loadSprintMemberships() {
            const isReload =
                selectedSprintId !== null
                && loadedSprintIdRef.current === selectedSprintId;
            // Only the very first load hides the page. Changing sprint keeps
            // the previous sprint on the page until the new one is loaded.
            const isFirstLoad = loadedSprintIdRef.current === null;
            if (isFirstLoad) {
                setIsLoading(true);
            } else if (!isReload) {
                setIsSwitchingSprint(true);
            }
            try {
                if (selectedSprintId === null) {
                    return;
                }
                // Only the teams that are part of this sprint (TEAM-5a),
                // also the deleted ones in past sprints.
                const [apiTeams, apiMemberships, apiCapacities, apiAvailability] =
                    await Promise.all([
                        getTeams({ sprint: selectedSprintId }),
                        getMemberships(undefined, selectedSprintId),
                        getTeamCapacities(selectedSprintId),
                        getAvailability(selectedSprintId),
                    ]);
                if (cancelled) return;

                setAvailability(new Map(
                    apiAvailability.map((row) => [row.user, row.availability_percent])
                ));

                const sprintTeams = apiTeams.map((apiTeam) => {
                    const team = mapApiTeamToTeam(apiTeam);
                    const teamMemberships = apiMemberships.filter(
                        (membership) => membership.team === team.id
                    );
                    const teamMembers = mapMembershipsToTeamMembers(
                        teamMemberships,
                        users
                    );
                    const teamCapacity = apiCapacities.find(
                        (capacity) => capacity.team === team.id
                    );
                    return {
                        ...team,
                        members: teamMembers,
                        memberCount: teamMembers.length,
                        ...capacityFields(teamCapacity),
                    };
                });
                setTeams(sprintTeams);
                loadedSprintIdRef.current = selectedSprintId;
                // Keep the selected team if it's in this sprint too.
                setSelectedTeamId((currentId) =>
                    sprintTeams.some((team) => team.id === currentId)
                        ? currentId
                        : sprintTeams[0]?.id ?? null
                );                
            } catch (error) {
                // A failed background reload keeps the current data.
                if (cancelled || isReload) return;
                setNotification({
                    type: "error",
                    message: error instanceof Error
                        ? error.message
                        : "Failed to load team members for this sprint.",
                });
                // Switching sprint failed: go back to the sprint still on
                // the page, so the header and the teams match.
                if (loadedSprintIdRef.current !== null) {
                    setSelectedSprintId(loadedSprintIdRef.current);
                }
            } finally {
                if (!cancelled) {
                    setIsLoading(false);
                    setIsSwitchingSprint(false);
                }
            }
        }

        void loadSprintMemberships();
        return () => {
            cancelled = true;
        };
    }, [isSprintListLoaded, selectedSprintId, users]);


    // While the EM is dragging or has a dialog open, nothing is reloaded,
    // so the data doesn't change under their hands.
    const isEditing =
        activeUser !== null
        || isCreateTeamOpen
        || addableTeams !== null
        || editingTeam !== null
        || deletingTeam !== null
        || addingMembersTeam !== null
        || refiningTeam !== null
        || applyToQuestion !== null
        || viewedUser !== null;

    // Reload every 30 seconds and when the user comes back to the tab.
    useEffect(() => {
        if (isEditing) return;

        const reloadIfVisible = () => {
            if (document.visibilityState === "visible") void reloadFromBackend();
        };
        const intervalId = window.setInterval(reloadIfVisible, RELOAD_INTERVAL_MS);
        window.addEventListener("focus", reloadIfVisible);
        // Switching back to this browser tab doesn't always fire "focus".
        document.addEventListener("visibilitychange", reloadIfVisible);
        return () => {
            window.clearInterval(intervalId);
            window.removeEventListener("focus", reloadIfVisible);
            document.removeEventListener("visibilitychange", reloadIfVisible);
        };
    }, [isEditing, reloadFromBackend]);

    const filteredSprints = sprints.filter((sprint) =>
        sprint.name.toLowerCase().includes(sprintSearch.trim().toLowerCase())
    );
    const selectedSprint = sprints.find(
        (sprint) => sprint.id === selectedSprintId
    ) ?? null;
    // Teams of a sprint that has ended can't be changed (the backend refuses it),
    // so the page is read-only like for Developers.
    const isSprintFinished =
        selectedSprint !== null && selectedSprint.status === "Finished";
    const isReadOnly = !canManageTeams || isSprintFinished;

    // A Product Owner sees all teams
    const isProductOwner = sessionUser?.role === "PRODUCT_OWNER";
    // A developer sees their own team on the right, not in the team list.
    const isDeveloper = sessionUser?.role === "DEVELOPER";
    const myTeam = isDeveloper
        ? teams.find((team) =>
            team.members.some((member) => member.user.id === sessionUser.id)
        ) ?? null
        : null;
    // The Scrum Master of the team in the selected sprint (Active or
    // Planning) can open its members and manage their unavailability
    // (not edit or delete them).
    const isMyTeamScrumMaster =
        !isSprintFinished
        && myTeam?.members.some(
            (member) =>
                member.user.id === sessionUser?.id && member.role === "SCRUM_MASTER"
        ) === true;

    const handleOpenMember = (userId: number) => {
        const apiUser = apiUsers.find((user) => user.id === userId);
        if (apiUser) setViewedUser(toUser(apiUser));
    };
    const listedTeams = myTeam
        ? teams.filter((team) => team.id !== myTeam.id)
        : teams;

    // Find the currently selected team (never the developer's own team).
    const selectedTeam =
        listedTeams.find((team) => team.id === selectedTeamId)
        ?? (myTeam ? listedTeams[0] ?? null : null);

    // Find developers who are already assigned to a team.
    const assignedUserIds = new Set(
        teams.flatMap((team) =>
            team.members.map((member) => member.user.id)
        )
    );

    // Only developers who are not assigned to any team can be selected.
    const availableDevelopers = users.filter(
        (user) => !assignedUserIds.has(user.id)
    );

    // Select a team from the left-hand team list.
    const handleSelectTeam = (team: Team) => {
        setSelectedTeamId(team.id);
        setNotification(null);
    };

    // Open the Edit Team modal.
    const handleEditTeam = (team: Team) => {
        if (!canManageTeams) return;
        setNotification(null);
        setEditingTeam(team);
    };

    // Open the Refine Capacity dialog.
    const handleOpenRefineCapacity = (team: Team) => {
        if (!canManageTeams) return;
        setNotification(null);
        setRefiningTeam(team);
    };

    // Save the refined capacity (null: back to the calculated one)
    // and show the new capacity from the backend.
    const handleRefineCapacity = async (
        refinedPoints: number | null,
        applyTo: ApplyTo
    ) => {
        if (!canManageTeams) {
            throw new Error("You do not have permission to manage teams.");
        }
        if (!refiningTeam || selectedSprintId === null) return;

        const teamId = refiningTeam.id;
        await setRefinedCapacity(teamId, selectedSprintId, refinedPoints, applyTo);

        const apiCapacities = await getTeamCapacities(selectedSprintId);
        const teamCapacity = apiCapacities.find(
            (capacity) => capacity.team === teamId
        );

        setTeams((currentTeams) =>
            currentTeams.map((team) =>
                team.id === teamId
                    ? { ...team, ...capacityFields(teamCapacity) }
                    : team
            )
        );
        setRefiningTeam(null);
        setNotification({
            type: "success",
            message: refinedPoints === null
                ? "Team capacity is calculated again."
                : "Team capacity refined successfully!",
        });
        void reloadFromBackend();
    };

    // Save the edited team.

/**
 * Save team information and synchronize membership changes
 * with the backend.
 */
const handleSaveTeam = async (
    updatedTeam: Team,
    newUsers: User[]
) => {
   if (!canManageTeams) throw new Error("You do not have permission to manage teams.");
    const sprintId = selectedSprintId;
    if (sprintId === null) throw new Error("Select a sprint before updating team members.");

    try {
        // Update the team's name and description in the backend.
        await updateTeam(updatedTeam.id, {
            name: updatedTeam.name,
            description: updatedTeam.description,
        });

        // Find the team's existing memberships for this sprint.
        const existingMemberships = await getMemberships(
            undefined,
            sprintId
        );

        const teamMemberships = existingMemberships.filter(
            (membership) => membership.team === updatedTeam.id
        );

        const updatedUserIds = new Set(
            updatedTeam.members.map((member) => member.user.id)
        );

        // Identify developers removed through the Edit Team modal.
        const removedMemberships = teamMemberships.filter(
            (membership) => !updatedUserIds.has(membership.user)
        );

        // Delete removed memberships from the backend.
        await Promise.all(
            removedMemberships.map((membership) =>
                deleteMembership(membership.id)
            )
        );

        // Add any new developers if the component supplies them.
        const existingUserIds = new Set(
            teamMemberships.map((membership) => membership.user)
        );

        const membersToAdd = newUsers.filter(
            (user) => !existingUserIds.has(user.id)
        );

        await Promise.all(
            membersToAdd.map((user) =>
                createMembership({
                    user: user.id,
                    team: updatedTeam.id,
                    sprint: sprintId,
                })
            )
        );

        // Fetch the latest memberships and capacity.
        const [apiMemberships, apiCapacities] = await Promise.all([
            getMemberships(undefined, sprintId),
            getTeamCapacities(sprintId),
        ]);

        const updatedMemberships = apiMemberships.filter(
            (membership) => membership.team === updatedTeam.id
        );

        const updatedMembers = mapMembershipsToTeamMembers(
            updatedMemberships,
            users
        );

        const teamCapacity = apiCapacities.find(
            (capacity) => capacity.team === updatedTeam.id
        );

        // Update the frontend using the latest backend information.
        setTeams((currentTeams) =>
            currentTeams.map((team) =>
                team.id === updatedTeam.id
                    ? {
                        ...updatedTeam,
                        members: updatedMembers,
                        memberCount: updatedMembers.length,
                        ...capacityFields(teamCapacity),
                    }
                    : team
            )
        );

        setSelectedTeamId(updatedTeam.id);
        setEditingTeam(null);

        setNotification({
            type: "success",
            message: "Team updated successfully!",
        });
        void reloadFromBackend();

        setActiveUser(null);
    } catch (error) {
        // Pass the error back to the modal so it can display it.
        throw error;
    }
};


    // Delete a team after the user confirms the action.

/**
 * Open the delete confirmation modal for a team.
 */
const handleDeleteTeam = (team: Team) => {
    if (!canManageTeams) return;
    setDeletingTeam(team);
};

/**
 * Delete the team after the user confirms in the modal.
 * The backend is responsible for deleting the team record.
 */
const confirmDeleteTeam = async (applyTo: ApplyTo) => {
    if (!deletingTeam || isDeletingTeam || selectedSprintId === null) return;
    const team = deletingTeam;

    setIsDeletingTeam(true);

    try {
        // Remove the team from this sprint (and the following ones) only.
        await deleteTeam(team.id, selectedSprintId, applyTo);

        // Remove the deleted team from the frontend state.
        const updatedTeams = teams.filter(
            (existingTeam) => existingTeam.id !== team.id
        );

        setTeams(updatedTeams);

        // Select another team if the deleted team was selected.
        if (selectedTeamId === team.id) {
            setSelectedTeamId(updatedTeams[0]?.id ?? null);
        }

        setNotification({
            type: "success",
            message: `"${team.name}" deleted successfully!`,
        });
        void reloadFromBackend();

        setActiveUser(null);
    } catch (error) {
        setNotification({
            type: "error",
            message:
                error instanceof Error
                    ? error.message
                    : "Failed to delete team.",
        });
    } finally {
        setIsDeletingTeam(false);
        setDeletingTeam(null);
    }
};

// A developer makes themselves Scrum Master of their own team in the
// selected sprint, or steps down (ROL-3). Only this sprint.
const handleSetScrumMaster = async (membershipId: number, isScrumMaster: boolean) => {
    if (!isDeveloper || isSprintFinished) return;
    try {
        await updateMembership(membershipId, {
            role: isScrumMaster ? "SCRUM_MASTER" : "DEVELOPER",
        });
        setNotification({
            type: "success",
            message: isScrumMaster
                ? "You are now the Scrum Master of your team."
                : "You are no longer the Scrum Master.",
        });
    } catch (error) {
        setNotification({
            type: "error",
            message: error instanceof Error
                ? error.message
                : "Failed to change the Scrum Master.",
        });
    }
    // Shows the new role (and someone else's, if they were faster).
    void reloadFromBackend();
};

/**
 * Remove a developer from a team and delete the corresponding
 * membership record from the backend.
 */
const handleRemoveMember = async (teamId: number, userId: number) => {
    if (!canManageTeams) return;
    const sprintId = selectedSprintId;
    if (sprintId === null) return;

    try {
        // Find the actual membership record for this team, user and sprint.
        const memberships = await getMemberships(undefined, sprintId);

        const membership = memberships.find(
            (item) => item.team === teamId && item.user === userId
        );

        if (!membership) {
            setNotification({
                type: "error",
                message: "Could not find this team membership.",
            });
            return;
        }

        const userName = users.find((user) => user.id === userId)?.name;
        const team = teams.find((item) => item.id === teamId);
        const teamName = team?.name;
        const refinedPoints = team?.refinedCapacityPoints ?? null;
        // The last member leaving also removes a refined capacity (backend).
        const isLastMember = (team?.memberCount ?? 0) <= 1;
        const applyTo = await askApplyTo(
            <>Remove <strong>{userName}</strong> from <strong>{teamName}</strong></>,
            refinedPoints !== null && isLastMember ? (
                <>
                    {userName} is the last member, so the refined capacity of{" "}
                    <strong>{refinedPoints} PTS</strong> will be removed too.
                </>
            ) : (
                refinedCapacityWarning(refinedPoints, <>removing {userName}</>)
            )
        );
        if (applyTo === null) return;

        // Delete the membership from the backend.
        await deleteMembership(membership.id, applyTo);

        // Retrieve updated memberships and team capacities.
        const [updatedMemberships, updatedCapacities] = await Promise.all([
            getMemberships(undefined, sprintId),
            getTeamCapacities(sprintId),
        ]);

        // Rebuild the selected team's members from backend data.
        const teamMemberships = updatedMemberships.filter(
            (item) => item.team === teamId
        );

        const teamMembers = mapMembershipsToTeamMembers(
            teamMemberships,
            users
        );

        const teamCapacity = updatedCapacities.find(
            (capacity) => capacity.team === teamId
        );

        // Update the UI with the latest backend membership data.
        setTeams((currentTeams) =>
            currentTeams.map((team) =>
                team.id === teamId
                    ? {
                        ...team,
                        members: teamMembers,
                        memberCount: teamMembers.length,
                        ...capacityFields(teamCapacity),
                    }
                    : team
            )
        );

        setNotification(
            refinedPoints !== null && teamMembers.length === 0
                ? {
                    type: "warning",
                    durationMs: CAPACITY_NOTICE_DURATION_MS,
                    message: "Team member removed. The team has no members left, "
                        + "so its refined capacity was removed.",
                }
                : refinedPoints !== null
                    ? {
                        type: "warning",
                        durationMs: CAPACITY_NOTICE_DURATION_MS,
                        message: refinedCapacityNotice(
                            "Team member removed.",
                            refinedPoints,
                            teamCapacity?.calculated_capacity_points,
                            true
                        ),
                    }
                    : {
                        type: "success",
                        message: "Team member removed successfully!",
                    }
        );
        void reloadFromBackend();

        setActiveUser(null);
    } catch (error) {
        setNotification({
            type: "error",
            message:
                error instanceof Error
                    ? error.message
                    : "Failed to remove team member.",
        });
    }
};


     // Store the developer being dragged so DragOverlay can display the card.
    const handleDragStart = (event: DragStartEvent) => {
        if (!canManageTeams) return;
    const draggedUser = event.active.data.current?.user as User | undefined;

    setActiveUser(draggedUser ?? null);
};

    // Assign a dragged developer to the currently selected team.

// Assign a dragged developer to the selected team and save the membership.
const handleDragEnd = async (event: DragEndEvent) => {
    if (!canManageTeams) return;
    const { active, over } = event;
    const sprintId = selectedSprintId;

    // Continue only when the developer is dropped in the team drop zone.
    if (sprintId === null || !over || over.id !== "team-drop-zone") return;

    const draggedUser = active.data.current?.user as User | undefined;

    if (!draggedUser || !selectedTeam) return;

    // Prevent assigning a developer who already belongs to a team.
    const alreadyAssigned = teams.some((team) =>
        team.members.some((member) => member.user.id === draggedUser.id)
    );

    if (alreadyAssigned) return;

    const teamId = selectedTeam.id;

    // Show the developer in the team right away, so the card doesn't jump
    // back to "Not in a Team" while the apply_to question is open.
    setTeams((currentTeams) =>
        currentTeams.map((team) =>
            team.id === teamId
                ? {
                    ...team,
                    members: [...team.members, { user: draggedUser }],
                    memberCount: team.memberCount + 1,
                }
                : team
        )
    );

    // Puts the developer back in "Not in a Team".
    const undoDrop = () =>
        setTeams((currentTeams) =>
            currentTeams.map((team) =>
                team.id === teamId
                    ? {
                        ...team,
                        members: team.members.filter(
                            (member) => member.user.id !== draggedUser.id
                        ),
                        memberCount: team.memberCount - 1,
                    }
                    : team
            )
        );

    const refinedPoints = selectedTeam.refinedCapacityPoints ?? null;
    const applyTo = await askApplyTo(
        <>Add <strong>{draggedUser.name}</strong> to <strong>{selectedTeam.name}</strong></>,
        refinedCapacityWarning(refinedPoints, <>adding {draggedUser.name}</>)
    );
    // Closed with X: the developer goes back to "Not in a Team".
    if (applyTo === null) {
        undoDrop();
        return;
    }
    try {
        // Save the developer-to-team assignment in the backend.
        await createMembership({
            user: draggedUser.id,
            team: selectedTeam.id,
            sprint: sprintId,
            apply_to: applyTo,
        });

        // Fetch the latest membership and capacity information.
        const [apiMemberships, apiCapacities] = await Promise.all([
            getMemberships(undefined, sprintId),
            getTeamCapacities(sprintId),
        ]);

        // Find all members belonging to the selected team.
        const teamMemberships = apiMemberships.filter(
            (membership) => membership.team === selectedTeam.id
        );

        // Match each membership with its frontend user.
        const teamMembers = mapMembershipsToTeamMembers(
            teamMemberships,
            users
        );

        // Get the newly calculated total team capacity.
        const teamCapacity = apiCapacities.find(
            (capacity) => capacity.team === selectedTeam.id
        );

        // Update the UI using the backend's latest data.
        setTeams((currentTeams) =>
            currentTeams.map((team) =>
                team.id === selectedTeam.id
                    ? {
                        ...team,
                        members: teamMembers,
                        memberCount: teamMembers.length,
                        ...capacityFields(teamCapacity),
                    }
                    : team
            )
        );

        setNotification(
            refinedPoints !== null
                ? {
                    type: "warning",
                    durationMs: CAPACITY_NOTICE_DURATION_MS,
                    message: refinedCapacityNotice(
                        `${draggedUser.name} was added to ${selectedTeam.name}.`,
                        refinedPoints,
                        teamCapacity?.calculated_capacity_points,
                        true
                    ),
                }
                : {
                    type: "success",
                    message: `${draggedUser.name} was added to ${selectedTeam.name}.`,
                }
        );
        void reloadFromBackend();
    } catch (error) {
        undoDrop();
        setNotification({
            type: "error",
            message:
                error instanceof Error
                    ? error.message
                    : "Failed to add developer to the team.",
        });
        // Someone else may have changed the teams meanwhile.
        void reloadFromBackend();
    }
};


    // Add the newly created team to the list and select it.
const handleCreateTeam = async (teamData: {
    name: string;
    description: string;
    members: User[];
}) => {
    if (!canManageTeams) throw new Error("You do not have permission to manage teams.");
    const sprintId = selectedSprintId;
    if (sprintId === null) throw new Error("Select a sprint before creating a team.");

    // A team can be created without members. Only when developers are
    // added, ask whether they join only this sprint or also the next ones.
    let applyTo: ApplyTo = "sprint";
    if (teamData.members.length > 0) {
        const answer = await askApplyTo(
            <>Add <strong>{formatNames(teamData.members)}</strong> to <strong>{teamData.name}</strong></>
        );
        // Cancelled: nothing is saved and the Create Team modal stays open.
        if (answer === null) return;
        applyTo = answer;
    }
    // First, save the team in the backend.
    // The team is added to this sprint and the following ones, never to
    // earlier ones. applyTo only decides where the developers are added.
    const createdApiTeam = await createTeam({
        name: teamData.name,
        description: teamData.description,
        sprint: sprintId,
        apply_to: "following",
    });

    // Next, create a membership for each selected developer.
    // Promise.allSettled allows us to identify partial failures
    // without accidentally creating the team again.
    const membershipResults = await Promise.allSettled(
        teamData.members.map((member) =>
            createMembership({
                user: member.id,
                team: createdApiTeam.id,
                sprint: sprintId,
                apply_to: applyTo,
            })
        )
    );

    // Retrieve the saved memberships and updated team capacity.
    const [apiMemberships, apiCapacities] = await Promise.all([
        getMemberships(undefined, sprintId),
        getTeamCapacities(sprintId),
    ]);

    // Match the selected developers with their saved memberships.
    const teamMemberships = apiMemberships.filter(
        (membership) => membership.team === createdApiTeam.id
    );

    const teamMembers = mapMembershipsToTeamMembers(
        teamMemberships,
        teamData.members
    );

    const teamCapacity = apiCapacities.find(
        (capacity) => capacity.team === createdApiTeam.id
    );

    // Convert the backend response into the frontend Team format.
    const newTeam: Team = {
        ...mapApiTeamToTeam(createdApiTeam),
        members: teamMembers,
        memberCount: teamMembers.length,
        ...capacityFields(teamCapacity),
    };

    setTeams((previousTeams) => [...previousTeams, newTeam]);
    setSelectedTeamId(createdApiTeam.id);
    setIsCreateTeamOpen(false);

    // Report whether every selected developer was assigned successfully.
    const failedAssignments = membershipResults.filter(
        (result) => result.status === "rejected"
    ).length;

    if (teamData.members.length === 0) {
        setNotification({
            type: "success",
            message: "Team created successfully!",
        });
    } else if (failedAssignments > 0) {
        setNotification({
            type: "warning",
            message: `Team created, but ${failedAssignments} developer assignment(s) failed.`,
        });
    } else {
        setNotification({
            type: "success",
            message: "Team created and developers assigned successfully!",
        });
    }
    void reloadFromBackend();
};

// Open the Add Team to Sprint modal with the teams not in this sprint.
const openAddTeamToSprint = async () => {
    try {
        const allTeams = await getTeams({ includeInactive: true });
        const inSprint = new Set(teams.map((team) => team.id));
        setAddableTeams(allTeams.filter((team) => !inSprint.has(team.id)));
    } catch (error) {
        setNotification({
            type: "error",
            message: error instanceof Error
                ? error.message
                : "Failed to load the teams. Please try again.",
        });
    }
};

// Add an existing team (also a deleted one) to the selected sprint.
const handleAddTeamToSprint = async (team: ApiTeam, withMembers: boolean) => {
    if (!canManageTeams) throw new Error("You do not have permission to manage teams.");
    const sprintId = selectedSprintId;
    if (sprintId === null) throw new Error("Select a sprint before adding a team.");

    // Only this sprint changes, so there is no apply_to question.
    const result = await addTeamToSprint(team.id, sprintId, withMembers);

    setAddableTeams(null);
    setSelectedTeamId(team.id);
    const joined = result.members_added;
    setNotification({
        type: "success",
        message: withMembers
            ? `${team.name} added to the sprint, ${joined} member${joined === 1 ? "" : "s"} joined.`
            : `${team.name} added to the sprint.`,
    });
    void reloadFromBackend();
};

// Add selected existing developers from the Team Details modal.

const handleAddMembersToTeam = async (addedMembers: User[]) => {
    if (!canManageTeams) throw new Error("You do not have permission to manage teams.");
    if (!addingMembersTeam) return;
    const sprintId = selectedSprintId;
    if (sprintId === null) return;

    const refinedPoints = addingMembersTeam.refinedCapacityPoints ?? null;
    const applyTo = await askApplyTo(
        <>Add <strong>{formatNames(addedMembers)}</strong> to <strong>{addingMembersTeam.name}</strong></>,
        refinedCapacityWarning(refinedPoints, <>adding {formatNames(addedMembers)}</>)
    );
    if (applyTo === null) return;

    try {
        // Save each selected developer as a membership in the backend.
        const results = await Promise.allSettled(
            addedMembers.map((user) =>
                createMembership({
                    user: user.id,
                    team: addingMembersTeam.id,
                    sprint: sprintId,
                    apply_to: applyTo,
                })
            )
        );

        // Fetch the latest memberships and calculated capacities.
        const [apiMemberships, apiCapacities] = await Promise.all([
            getMemberships(undefined, sprintId),
            getTeamCapacities(sprintId),
        ]);

        // Find all memberships belonging to the selected team.
        const teamMemberships = apiMemberships.filter(
            (membership) => membership.team === addingMembersTeam.id
        );

        // Map backend memberships to frontend team members.
        const teamMembers = mapMembershipsToTeamMembers(
            teamMemberships,
            users
        );

        // Retrieve the updated total team capacity.
        const teamCapacity = apiCapacities.find(
            (capacity) => capacity.team === addingMembersTeam.id
        );

        // Update the selected team using the latest backend data.
        setTeams((currentTeams) =>
            currentTeams.map((team) =>
                team.id === addingMembersTeam.id
                    ? {
                        ...team,
                        members: teamMembers,
                        memberCount: teamMembers.length,
                        ...capacityFields(teamCapacity),
                    }
                    : team
            )
        );

        setSelectedTeamId(addingMembersTeam.id);
        setAddingMembersTeam(null);

        const failedAssignments = results.filter(
            (result) => result.status === "rejected"
        ).length;

        setNotification(
            failedAssignments > 0
                ? {
                    type: "warning",
                    message: `${addedMembers.length - failedAssignments} developer(s) added. ${failedAssignments} assignment(s) failed.`,
                }
                : refinedPoints !== null
                    ? {
                        type: "warning",
                        durationMs: CAPACITY_NOTICE_DURATION_MS,
                        message: refinedCapacityNotice(
                            "Team members added.",
                            refinedPoints,
                            teamCapacity?.calculated_capacity_points,
                            true
                        ),
                    }
                    : {
                        type: "success",
                        message: "Team members added successfully!",
                    }
        );
        void reloadFromBackend();
    } catch (error) {
        setNotification({
            type: "error",
            message:
                error instanceof Error
                    ? error.message
                    : "Failed to add team members.",
        });
    }
};


    return (
        <main className={styles.teamsPage}>
            {/* Page heading and actions */}
            <header className={styles.pageHeader}>
                <div className="page-title">
                    <h1>Teams</h1>
                    <p className="page-description">
                        {isSprintFinished
                            ? "This sprint has ended, so its teams can't be changed."
                            : isReadOnly
                                ? "View teams and their members."
                                : "Manage teams and their members."}
                    </p>
                </div>
                <div className={styles.pageActions}>
                    {!isReadOnly && (
                        <Button
                            type="button"
                            onClick={() => setIsCreateTeamOpen(true)}
                            disabled={
                                selectedSprintId === null
                                || isLoading
                                || isSwitchingSprint
                                || isSprintsLoading
                            }
                            title={
                                selectedSprintId === null
                                    ? "Select a sprint to create a team"
                                    : "Create a new team"
                            }
                        >
                            + New Team
                        </Button>
                    )}
                    {!isReadOnly && (
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={() => void openAddTeamToSprint()}
                            disabled={
                                selectedSprintId === null
                                || isLoading
                                || isSwitchingSprint
                                || isSprintsLoading
                            }
                            title={
                                selectedSprintId === null
                                    ? "Select a sprint to add a team"
                                    : "Add an existing team to this sprint"
                            }
                        >
                            + Add Team to Sprint
                        </Button>
                    )}
                    <div className={styles.sprintPicker} ref={sprintPickerRef}>
                        <button
                            type="button"
                            id="sprint-select"
                            className={styles.sprintPickerButton}
                            role="combobox"
                            aria-label="Select sprint"
                            aria-haspopup="listbox"
                            aria-expanded={isSprintPickerOpen}
                            disabled={isSprintsLoading || sprints.length === 0}
                            onClick={() => {
                                setIsSprintPickerOpen((open) => !open);
                                setSprintSearch("");
                            }}
                        >
                            <span
                                className={styles.sprintPickerName}
                                title={selectedSprint?.name}
                            >
                                {selectedSprint?.name
                                    ?? (isSprintsLoading ? "" : "No sprints available")}
                            </span>
                            <span className={styles.sprintPickerChevron} aria-hidden="true" />
                        </button>
                        {isSprintPickerOpen && (
                            <div className={styles.sprintPickerMenu}>
                                <input
                                    type="search"
                                    className={styles.sprintSearch}
                                    placeholder="Search sprints..."
                                    aria-label="Search sprints"
                                    value={sprintSearch}
                                    onChange={(event) => setSprintSearch(event.target.value)}
                                    autoFocus
                                />
                                <div className={styles.sprintOptions} role="listbox" aria-label="Sprints">
                                    {filteredSprints.map((sprint) => (
                                        <button
                                            key={sprint.id}
                                            type="button"
                                            role="option"
                                            aria-selected={sprint.id === selectedSprintId}
                                            className={sprint.id === selectedSprintId
                                                ? styles.sprintOptionSelected
                                                : styles.sprintOption}
                                            onClick={() => {
                                                setSelectedSprintId(sprint.id);
                                                setIsSprintPickerOpen(false);
                                                setSprintSearch("");
                                                setNotification(null);
                                                setIsCreateTeamOpen(false);
                                                setAddableTeams(null);
                                                setEditingTeam(null);
                                                setAddingMembersTeam(null);
                                                setActiveUser(null);
                                            }}
                                        >
                                            {sprint.name}
                                            <span className={styles.sprintOptionDates}>
                                                {formatSprintDate(sprint.start_date)} –{" "}
                                                {formatSprintDate(sprint.end_date)}
                                            </span>
                                        </button>
                                    ))}
                                    {filteredSprints.length === 0 && (
                                        <p className={styles.noSprintResults}>No sprints found</p>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </header>

            {notification && (
                <Notification
                    key={`${notification.type}-${notification.message}`}
                    type={notification.type}
                    message={notification.message}
                    durationMs={notification.durationMs}
                />
            )}
            {!isLoading && selectedSprintId === null && (
                <p className={styles.loadingMessage} role="status">
                    No sprints available. Create a sprint to view team members.
                </p>
            )}

            {/* Team list, team details and unassigned developers */}
            {!isLoading && selectedSprintId !== null && (
            <DndContext
                onDragStart={handleDragStart}
                onDragEnd={(event) => {
                    handleDragEnd(event);
                    setActiveUser(null);
                }}
                onDragCancel={() => setActiveUser(null)}
            >
                <div
                    className={`${styles.teamsLayout} ${
                        isDeveloper ? styles.developerLayout : ""
                    } ${isProductOwner ? styles.productOwnerLayout : ""} ${
                        isSwitchingSprint ? styles.switchingSprint : ""
                    } ${showSwitchingDim ? styles.switchingSprintSlow : ""}`}
                    aria-busy={isSwitchingSprint}
                >
                    <TeamList
                        teams={listedTeams}
                        selectedTeamId={selectedTeam?.id ?? null}
                        onSelectTeam={handleSelectTeam}
                    />

                    {/* The key closes the ⋯ menu when another team or sprint is shown. */}
                    <TeamDetails
                        key={`${selectedSprintId}-${selectedTeam?.id}`}
                        team={selectedTeam}
                        onEditTeam={handleEditTeam}
                        onDeleteTeam={handleDeleteTeam}
                        onRemoveMember={handleRemoveMember}
                        onAddMembers={setAddingMembersTeam}
                        onRefineCapacity={handleOpenRefineCapacity}
                        availability={availability}
                        readOnly={isReadOnly}
                    />

                    {isDeveloper && sessionUser ? (
                        <MyTeam
                            team={myTeam}
                            currentUserId={sessionUser.id}
                            availability={availability}
                            canChangeScrumMaster={!isSprintFinished}
                            onSetScrumMaster={(membershipId, isScrumMaster) =>
                                void handleSetScrumMaster(membershipId, isScrumMaster)
                            }
                            onMemberClick={isMyTeamScrumMaster ? handleOpenMember : undefined}
                        />
                    ) : !isProductOwner && (
                        <MemberPool
                            users={availableDevelopers}
                            availability={availability}
                            title="Not in a Team"
                            readOnly={isReadOnly}
                        />
                    )}
                </div>
                <DragOverlay>
                    {activeUser ? (
                        <div className={styles.dragOverlayCard}>
                            <strong>{activeUser.name}</strong>
                            <span>{activeUser.role}</span>
                        </div>
                    ) : null}
                </DragOverlay>
            </DndContext>
            )}

            {/* Create Team modal */}
            {!isReadOnly && isCreateTeamOpen && (
                <CreateTeam
                    isOpen={isCreateTeamOpen}
                    availableDevelopers={availableDevelopers}
                    existingTeams={teams}
                    onClose={() => setIsCreateTeamOpen(false)}
                    onCreate={handleCreateTeam}
                />
            )}

            {/* Add Team to Sprint modal */}
            {!isReadOnly && addableTeams !== null && (
                <AddTeamToSprint
                    isOpen={true}
                    sprintName={selectedSprint?.name ?? "this sprint"}
                    teams={addableTeams}
                    onClose={() => setAddableTeams(null)}
                    onAdd={handleAddTeamToSprint}
                />
            )}

            {/* Edit Team modal */}
            {!isReadOnly && editingTeam && (
                <EditTeam
                    isOpen={true}
                    team={editingTeam}
                    onClose={() => setEditingTeam(null)}
                    onSave={handleSaveTeam}
                />
            )}

            {/* Delete Team confirmation modal */}
            {!isReadOnly && deletingTeam && (
                <DeleteTeamDialog
                    team={deletingTeam}
                    sprintName={selectedSprint?.name ?? "this sprint"}
                    isDeleting={isDeletingTeam}
                    onCancel={() => setDeletingTeam(null)}
                    onConfirm={(applyTo) => void confirmDeleteTeam(applyTo)}
                />
            )}

            {/* Add Members modal opened from Team Details */}
            {!isReadOnly && addingMembersTeam && (
                <AddMembers
                    teamName={addingMembersTeam.name}
                    availableDevelopers={availableDevelopers}
                    onClose={() => setAddingMembersTeam(null)}
                    onConfirm={handleAddMembersToTeam}
                />
            )}
            {/* Refine Capacity modal opened from Team Details */}
            {!isReadOnly && refiningTeam && (
                <RefineCapacityDialog
                    team={refiningTeam}
                    sprintName={selectedSprint?.name ?? "this sprint"}
                    onClose={() => setRefiningTeam(null)}
                    onSave={handleRefineCapacity}
                />
            )}
            {/* View User opened by the Scrum Master from My Team: only
                Manage Unavailability, no edit or delete. */}
            <ViewUser
                user={viewedUser}
                canManageUsers={false}
                canManageUnavailability={isMyTeamScrumMaster}
                currentUserId={sessionUser?.id ?? null}
                onClose={() => {
                    setViewedUser(null);
                    // Unavailability changes the availability % and the capacity.
                    void reloadFromBackend();
                }}
                onUserChange={setViewedUser}
                onUserDetailsLoaded={(apiUser) =>
                    setViewedUser((current) =>
                        current?.id === apiUser.id
                            ? { ...current, ...apiUser, name: getUserName(apiUser) }
                            : current
                    )
                }
                onUserDelete={() => setViewedUser(null)}
            />
            {/* "Only this sprint or also the following ones?" question */}
            {applyToQuestion && (
                <ApplyToDialog
                    title={applyToQuestion.title}
                    warning={applyToQuestion.warning}
                    sprintName={selectedSprint?.name ?? "this sprint"}
                    onChoose={answerApplyTo}
                    onCancel={() => answerApplyTo(null)}
                />
            )}
        </main>
    );
}
