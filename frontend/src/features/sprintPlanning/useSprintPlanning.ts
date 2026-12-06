import { useCallback, useEffect, useRef, useState } from "react";

import { useAuth } from "../authentication/authContext";
import { updateTicket } from "../productBacklog/productBacklogApi";
import type { BacklogTicket } from "../productBacklog/productBacklogTypes";
import { getUserSprintTeams } from "../teams/teamsApi";
import {
    createSprint,
    deleteSprint,
    getSprintPlanningData,
    getSprints,
    updateSprint,
} from "./sprintPlanningApi";
import type { PlannedTicket, PlanningTeam, SprintDraft, SprintPayload } from "./sprintPlanningTypes";
import {
    getTodayDateInputValue,
    toSprintDraft,
} from "./sprintPlanningUtils";

// This hook coordinates Sprint Planning's data, UI state, and actions.
// It keeps the page component focused on rendering the overview or selected sprint,
// while handling loading, persistence, permissions, and sprint/ticket updates here.

// Keep the last planning context when navigating to another page in this tab.
const SELECTED_SPRINT_STORAGE_KEY = "scrumflow.sprintPlanning.selectedSprintId";
const SELECTED_TEAM_STORAGE_KEY = "scrumflow.sprintPlanning.selectedTeamId";
const VIEW_MODE_STORAGE_KEY = "scrumflow.sprintPlanning.viewMode";

function getStoredSelection(key: string): number | null {
    const storedValue = sessionStorage.getItem(key);
    if (!storedValue) return null;
    const selectedId = Number(storedValue);
    return Number.isSafeInteger(selectedId) ? selectedId : null;
}

function getStoredViewMode(): "overview" | "planning" {
    return sessionStorage.getItem(VIEW_MODE_STORAGE_KEY) === "overview"
        ? "overview"
        : "planning";
}

export default function useSprintPlanning() {
    const { permissions, user } = useAuth();
    // Keep permission checks here so UI actions and data updates use the same rules.
    const canEditTickets = user?.role === "PRODUCT_OWNER" || user?.role === "DEVELOPER";
    const canEditTicketTeams = user?.role === "PRODUCT_OWNER";
    const canTogglePlanning = user?.role === "PRODUCT_OWNER";
    const canCreateSprint = permissions.canCreateSprints;
    const canPlanSprint = permissions.canPlanSprints;
    const isDeveloper = user?.role === "DEVELOPER";

    // Keep source data and per-sprint plans separate so the overview can show several sprints at once.
    const [tickets, setTickets] = useState<BacklogTicket[]>([]);
    const [teams, setTeams] = useState<PlanningTeam[]>([]);
    const [sprints, setSprints] = useState<SprintDraft[]>([]);
    const [selectedSprintId, setSelectedSprintId] = useState<number | null>(
        () => getStoredSelection(SELECTED_SPRINT_STORAGE_KEY)
    );
    const [plannedBySprint, setPlannedBySprint] = useState<Record<number, PlannedTicket[]>>({});
    const [developerTeamBySprint, setDeveloperTeamBySprint] = useState<Record<number, number | null>>({});
    const developerTeamsRequestId = useRef(0);
    const [selectedTeamId, setSelectedTeamId] = useState<number | null>(
        () => getStoredSelection(SELECTED_TEAM_STORAGE_KEY)
    );
    const [search, setSearch] = useState("");
    const [isSprintsLoading, setIsSprintsLoading] = useState(true);
    const [error, setError] = useState("");
    const [notification, setNotification] = useState<{
        type: "success";
        message: string;
    } | {
        type: "error";
        message: string;
    } | null>(null);
    const [isFormOpen, setIsFormOpen] = useState(false);
    const [editingSprint, setEditingSprint] = useState<SprintDraft | null>(null);
    const [isDeleteOpen, setIsDeleteOpen] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);
    const [deleteError, setDeleteError] = useState("");
    const [viewMode, setViewMode] = useState<"overview" | "planning">(getStoredViewMode);
    const [planningLockedBySprint, setPlanningLockedBySprint] = useState<Record<number, boolean>>({});
    const [viewedTicket, setViewedTicket] = useState<BacklogTicket | null>(null);
    const [ticketToEdit, setTicketToEdit] = useState<BacklogTicket | null>(null);
    const [teamModalTicketId, setTeamModalTicketId] = useState<number | null>(null);
    const [teamModalSelection, setTeamModalSelection] = useState<number[]>([]);
    const [teamModalSearch, setTeamModalSearch] = useState("");
    const [overviewFilterOpen, setOverviewFilterOpen] = useState(false);
    const [backlogFilterOpen, setBacklogFilterOpen] = useState(false);
    const [overviewTypeFilter, setOverviewTypeFilter] = useState("");
    const [overviewStatusFilter, setOverviewStatusFilter] = useState("");
    const [backlogStatusFilter, setBacklogStatusFilter] = useState("");

    // Load the shared backlog and team list alongside this sprint's planned tickets.
    const loadPlanningData = useCallback(async (sprintId: number) => {
        setError("");
        try {
            const data = await getSprintPlanningData(sprintId);
            setTickets(data.tickets);
            setTeams(data.teams);
            // Index plans by sprint so switching views does not discard already loaded sprint data.
            setPlannedBySprint((current) => ({
                ...current,
                [sprintId]: data.plannedTickets.map((ticket) => ({
                    ticket,
                    teamIds: ticket.teams,
                })),
            }));
            const selectableTeams = data.teams.filter((team) => team.is_active);
            setSelectedTeamId((current) =>
                selectableTeams.some((team) => team.id === current)
                    ? current
                    : selectableTeams[0]?.id ?? null
            );
        } catch (loadError) {
            setError(
                loadError instanceof Error
                    ? loadError.message
                    : "Failed to load sprint planning data."
            );
        }
    }, []);

    const loadSprints = useCallback(async () => {
        setIsSprintsLoading(true);
        setError("");
        try {
            const apiSprints = await getSprints();
            const loadedSprints = apiSprints.map(toSprintDraft);
            setSprints(loadedSprints);
            // Keep a valid selection; only choose a default sprint when opening in planning mode.
            setSelectedSprintId((current) =>
                loadedSprints.some((item) => item.id === current)
                    ? current
                    : viewMode === "planning"
                        ? loadedSprints[0]?.id ?? null
                        : null
            );
        } catch (loadError) {
            setError(
                loadError instanceof Error
                    ? loadError.message
                    : "Failed to load sprints."
            );
        } finally {
            setIsSprintsLoading(false);
        }
    }, [viewMode]);

    const loadDeveloperTeams = useCallback(async () => {
        const requestId = ++developerTeamsRequestId.current;
        if (!isDeveloper || user?.id === undefined || sprints.length === 0) {
            setDeveloperTeamBySprint({});
            return;
        }

        setDeveloperTeamBySprint({});
        try {
            const memberships = await Promise.all(sprints.map(async (item) => {
                const userTeams = await getUserSprintTeams(user.id, item.id);
                return [item.id, userTeams[0]?.id ?? null] as const;
            }));
            if (developerTeamsRequestId.current !== requestId) return;
            setDeveloperTeamBySprint(Object.fromEntries(memberships));
        } catch (loadError) {
            if (developerTeamsRequestId.current !== requestId) return;
            setDeveloperTeamBySprint({});
            setError(
                loadError instanceof Error
                    ? loadError.message
                    : "Failed to load your sprint team assignments."
            );
        }
    }, [isDeveloper, sprints, user?.id]);

    useEffect(() => {
        void loadSprints();
    }, [loadSprints]);

    useEffect(() => {
        void loadDeveloperTeams();
    }, [loadDeveloperTeams]);

    useEffect(() => {
        if (viewMode !== "overview" || sprints.length === 0) return;
        // The overview needs each sprint's planned tickets, not only the currently selected sprint.
        void Promise.all(sprints.map((item) => getSprintPlanningData(item.id)))
            .then((results) => {
                results.forEach((data, index) => {
                    const sprintId = sprints[index].id;
                    setPlannedBySprint((current) => ({
                        ...current,
                        [sprintId]: data.plannedTickets.map((ticket) => ({
                            ticket,
                            teamIds: ticket.teams,
                        })),
                    }));
                });
                setTeams(results.find((data) => data.teams.length > 0)?.teams ?? results[0]?.teams ?? []);
                setTickets(results[0]?.tickets ?? []);
            })
            .catch((loadError) => {
                setError(loadError instanceof Error ? loadError.message : "Failed to load sprint overview.");
            });
    }, [sprints, viewMode]);

    useEffect(() => {
        if (selectedSprintId === null) {
            sessionStorage.removeItem(SELECTED_SPRINT_STORAGE_KEY);
            return;
        }
        sessionStorage.setItem(SELECTED_SPRINT_STORAGE_KEY, String(selectedSprintId));
    }, [selectedSprintId]);

    // Persist view mode separately: returning to the overview should not reopen the last sprint.
    useEffect(() => {
        sessionStorage.setItem(VIEW_MODE_STORAGE_KEY, viewMode);
    }, [viewMode]);

    useEffect(() => {
        if (selectedTeamId === null) {
            sessionStorage.removeItem(SELECTED_TEAM_STORAGE_KEY);
            return;
        }
        sessionStorage.setItem(SELECTED_TEAM_STORAGE_KEY, String(selectedTeamId));
    }, [selectedTeamId]);

    useEffect(() => {
        if (
            isSprintsLoading
            || selectedSprintId === null
            || !sprints.some((item) => item.id === selectedSprintId)
        ) {
            return;
        }
        // Do not fetch a sprint until the list is ready and the saved ID is confirmed to exist.
        void loadPlanningData(selectedSprintId);
    }, [isSprintsLoading, loadPlanningData, selectedSprintId, sprints]);

    // Derive the selected sprint's view from cached data, and build the overview backlog by excluding planned tickets.
    const sprint = sprints.find((item) => item.id === selectedSprintId) ?? null;
    const plannedTickets = (selectedSprintId === null ? [] : plannedBySprint[selectedSprintId] ?? [])
        .slice()
        .sort((a, b) => a.ticket.priority - b.ticket.priority || a.ticket.id - b.ticket.id);
    const selectedDeveloperTeamId = selectedSprintId === null
        ? null
        : developerTeamBySprint[selectedSprintId] ?? null;
    const visiblePlannedTickets = isDeveloper
        ? plannedTickets.filter(({ teamIds }) =>
            selectedDeveloperTeamId !== null && teamIds.includes(selectedDeveloperTeamId)
        )
        : plannedTickets;
    const overviewPlannedBySprint = isDeveloper
        ? Object.fromEntries(Object.entries(plannedBySprint).map(([sprintId, planned]) => {
            const teamId = developerTeamBySprint[Number(sprintId)] ?? null;
            return [
                Number(sprintId),
                teamId === null
                    ? []
                    : planned.filter(({ teamIds }) => teamIds.includes(teamId)),
            ];
        }))
        : plannedBySprint;
    const availableTeams = teams;
    const activeTeams = availableTeams.filter((team) =>
        team.is_active && (
            !isDeveloper
            || (selectedDeveloperTeamId !== null && team.id === selectedDeveloperTeamId)
        )
    );
    const plannedTicketIds = new Set(plannedTickets.map(({ ticket }) => ticket.id));
    const backlogTeamIds = new Set(
        sprints
            .filter((item) => item.status !== "Finished")
            .map((item) => developerTeamBySprint[item.id])
            .filter((teamId): teamId is number => teamId !== null && teamId !== undefined)
    );
    const overviewBacklogTickets = tickets
        .filter((ticket) => !plannedTicketIds.has(ticket.id))
        .filter((ticket) =>
            !isDeveloper || ticket.teams.some((teamId) => backlogTeamIds.has(teamId))
        )
        .sort((a, b) => a.priority - b.priority || a.id - b.id);
    const editingTickets = Array.from(new Map(
        [
            ...tickets,
            ...Object.values(plannedBySprint).flat().map(({ ticket }) => ticket),
        ].map((ticket) => [ticket.id, ticket])
    ).values());
    const canDeleteSprint = canPlanSprint
        && sprint !== null
        && sprint.startDate > getTodayDateInputValue();
    const planningLocked = sprint !== null
        ? planningLockedBySprint[sprint.id] === true
        : false;

    const updateTicketState = (updatedTicket: BacklogTicket) => {
        // A ticket can appear in the backlog and in any sprint cache; keep every copy in sync after edits.
        setTickets((current) => current.map((ticket) =>
            ticket.id === updatedTicket.id ? updatedTicket : ticket
        ));
        setPlannedBySprint((current) => Object.fromEntries(
            Object.entries(current).map(([sprintId, planned]) => [
                Number(sprintId),
                planned.map((item) => item.ticket.id === updatedTicket.id
                    ? { ticket: updatedTicket, teamIds: updatedTicket.teams }
                    : item
                ),
            ])
        ) as Record<number, PlannedTicket[]>);
    };

    const updateTeamAssignments = async (ticketId: number, teamIds: number[]) => {
        if (!canEditTicketTeams) return false;
        try {
            const updatedTicket = await updateTicket(ticketId, { teams: teamIds });
            updateTicketState(updatedTicket);
            setNotification({ type: "success", message: "Team assignments updated." });
            return true;
        } catch (updateError) {
            setNotification({
                type: "error",
                message: updateError instanceof Error
                    ? updateError.message
                    : "Unable to update team assignments.",
            });
            return false;
        }
    };

    const removeTeamAssignment = (ticketId: number, teamId: number, currentTeamIds: number[]) => {
        if (!canEditTicketTeams) return;
        const remainingTeamIds = currentTeamIds.filter((id) => id !== teamId);
        const sourceSprintId = Object.entries(plannedBySprint).find(([, planned]) =>
            planned.some(({ ticket }) => ticket.id === ticketId)
        )?.[0];
        if (
            sourceSprintId !== undefined
            && planningLockedBySprint[Number(sourceSprintId)]
        ) {
            setNotification({
                type: "error",
                message: "Open planning before changing team assignments.",
            });
            return;
        }
        if (sourceSprintId !== undefined && remainingTeamIds.length === 0) {
            setNotification({
                type: "error",
                message: "A sprint ticket must have at least one assigned team.",
            });
            return;
        }
        void updateTeamAssignments(ticketId, remainingTeamIds);
    };

    const saveTeamAssignments = async () => {
        if (!canEditTicketTeams || teamModalTicketId === null) return;
        const succeeded = await updateTeamAssignments(teamModalTicketId, teamModalSelection);
        if (succeeded) setTeamModalTicketId(null);
    };

    const moveTicket = async (
        ticketId: number,
        destinationSprintId: number | null,
        teamIds?: number[],
        sourceSprintId?: number | null
    ) => {
        if (!canPlanSprint) return;
        // Drag/drop callers may provide the source sprint; otherwise find which cached sprint owns the ticket.
        const sourceId = sourceSprintId === undefined
            ? Object.entries(plannedBySprint).find(([, planned]) =>
                planned.some((item) => item.ticket.id === ticketId)
            )?.[0]
            : sourceSprintId === null ? undefined : String(sourceSprintId);
        const sourceSprint = sourceId === undefined ? null : Number(sourceId);
        if (
            (sourceSprint !== null && planningLockedBySprint[sourceSprint])
            || (destinationSprintId !== null && planningLockedBySprint[destinationSprintId])
        ) {
            setNotification({ type: "error", message: "Open planning before moving tickets to or from this sprint." });
            return;
        }
        if (destinationSprintId !== null && sourceSprint === destinationSprintId) return;

        const ticket = tickets.find((item) => item.id === ticketId)
            ?? Object.values(plannedBySprint)
                .flat()
                .find((item) => item.ticket.id === ticketId)?.ticket;
        if (!ticket) return;
        if (isDeveloper) {
            const sourceTeamId = sourceSprint === null
                ? null
                : developerTeamBySprint[sourceSprint];
            const canAccessSource = sourceSprint === null
                ? ticket.teams.some((teamId) => backlogTeamIds.has(teamId))
                : sourceTeamId !== undefined
                    && sourceTeamId !== null
                    && ticket.teams.includes(sourceTeamId);
            const destinationTeamId = destinationSprintId === null
                ? null
                : developerTeamBySprint[destinationSprintId] ?? null;
            const keepsTeamAssignments = teamIds === undefined
                || (
                    teamIds.length === ticket.teams.length
                    && ticket.teams.every((teamId) => teamIds.includes(teamId))
                );
            if (
                !canAccessSource
                || (destinationSprintId !== null && (
                    destinationTeamId === null
                    || !ticket.teams.includes(destinationTeamId)
                ))
                || !keepsTeamAssignments
            ) {
                setNotification({
                    type: "error",
                    message: "Only tickets assigned to your team can be moved, and team assignments cannot be changed.",
                });
                return;
            }
        }
        const selectedTeam = teams.find((team) => team.id === selectedTeamId);
        const destinationTeams = destinationSprintId === null
            ? undefined
            : teamIds ?? (ticket.teams.length
                ? ticket.teams
                : selectedTeam
                    ? [selectedTeam.id]
                    : []);
        if (destinationSprintId !== null && (!destinationTeams || destinationTeams.length === 0)) {
            setNotification({
                type: "error",
                message: "Select at least one team before adding a ticket to the sprint.",
            });
            return;
        }

        setNotification(null);
        try {
            const payload = destinationTeams === undefined
                ? { sprint: destinationSprintId }
                : { sprint: destinationSprintId, teams: destinationTeams };
            const updatedTicket = await updateTicket(ticketId, payload);
            setPlannedBySprint((current) => {
                // Remove the ticket from every cached sprint before adding it to its destination.
                const next = Object.fromEntries(
                    Object.entries(current).map(([id, planned]) => [
                        id,
                        planned.filter((item) => item.ticket.id !== ticketId),
                    ])
                ) as Record<number, PlannedTicket[]>;
                if (destinationSprintId !== null) {
                    next[destinationSprintId] = [
                        ...(next[destinationSprintId] ?? []),
                        { ticket: updatedTicket, teamIds: updatedTicket.teams },
                    ].sort((a, b) => a.ticket.priority - b.ticket.priority || a.ticket.id - b.ticket.id);
                }
                return next;
            });
            if (destinationSprintId === null) {
                setTickets((current) => [
                    ...current.filter((item) => item.id !== ticketId),
                    updatedTicket,
                ].sort((a, b) => a.priority - b.priority || a.id - b.id));
                setNotification({ type: "success", message: "Ticket returned to backlog." });
            } else {
                setTickets((current) => current.filter((item) => item.id !== ticketId));
                setNotification({
                    type: "success",
                    message: sourceSprint === null ? "Ticket added to sprint." : "Ticket moved to another sprint.",
                });
            }
        } catch (moveError) {
            setNotification({
                type: "error",
                message: moveError instanceof Error
                    ? moveError.message
                    : "Unable to update the ticket sprint.",
            });
        }
    };

    const openCreateForm = () => {
        if (!canCreateSprint || !canPlanSprint) return;
        setNotification(null);
        setEditingSprint(null);
        setIsFormOpen(true);
    };

    const openEditForm = () => {
        if (!canPlanSprint) return;
        setNotification(null);
        setEditingSprint(sprint);
        setIsFormOpen(true);
    };

    const openDeleteDialog = () => {
        setDeleteError("");
        setNotification(null);
        setIsDeleteOpen(true);
    };

    const handleSubmitSprint = async (payload: SprintPayload) => {
        if (!canPlanSprint) throw new Error("You do not have permission to plan sprints.");
        try {
            if (editingSprint) {
                const updated = await updateSprint(editingSprint.id, payload);
                const updatedSprint = toSprintDraft(updated);
                setSprints((current) =>
                    current
                        .map((item) => item.id === updatedSprint.id ? updatedSprint : item)
                        .sort((a, b) => a.startDate.localeCompare(b.startDate))
                );
                setSelectedSprintId(updatedSprint.id);
                setNotification({ type: "success", message: "Sprint updated successfully." });
                return;
            }

            const created = await createSprint(payload);
            const createdSprint = toSprintDraft(created);
            setSprints((current) =>
                [...current, createdSprint].sort((a, b) => a.startDate.localeCompare(b.startDate))
            );
            setPlannedBySprint((current) => ({ ...current, [createdSprint.id]: [] }));
            // Open the sprint just created so planning can continue immediately.
            setSelectedSprintId(createdSprint.id);
            setNotification({ type: "success", message: "Sprint created successfully." });
        } catch (submitError) {
            setNotification({
                type: "error",
                message: submitError instanceof Error
                    ? submitError.message
                    : "Unable to save the sprint.",
            });
            throw submitError;
        }
    };

    const handleDeleteSprint = async () => {
        if (!canPlanSprint || isDeleting || selectedSprintId === null) return;
        setIsDeleting(true);
        setDeleteError("");
        setNotification(null);
        try {
            const plannedTicketsToReturn = plannedBySprint[selectedSprintId] ?? [];
            await deleteSprint(selectedSprintId);
            // Deleting a sprint returns its tickets to the backlog locally, matching the server-side behavior.
            setTickets((current) => [
                ...current,
                ...plannedTicketsToReturn.map(({ ticket }) => ({ ...ticket, sprint: null })),
            ].sort((a, b) => a.priority - b.priority));
            const remaining = sprints.filter((item) => item.id !== selectedSprintId);
            setSprints(remaining);
            setPlannedBySprint((current) => {
                const next = { ...current };
                delete next[selectedSprintId];
                return next;
            });
            setSelectedSprintId(remaining[0]?.id ?? null);
            setIsDeleteOpen(false);
            setNotification({ type: "success", message: "Sprint deleted successfully." });
        } catch (deleteFailure) {
            const message = deleteFailure instanceof Error
                ? deleteFailure.message
                : "Failed to delete the sprint.";
            setDeleteError(message);
            setNotification({ type: "error", message });
        } finally {
            setIsDeleting(false);
        }
    };

    const togglePlanningLock = (sprintId: number) => {
        if (!canTogglePlanning) return;
        setPlanningLockedBySprint((current) => ({
            ...current,
            [sprintId]: !current[sprintId],
        }));
    };

    const retryLoad = () => {
        if (selectedSprintId === null) {
            void loadSprints();
        } else {
            void loadPlanningData(selectedSprintId);
        }
        void loadDeveloperTeams();
    };

    // Group the hook's contract by purpose so the page can pass only the relevant values to each child.
    return {
        permissions: {
            canCreateSprint,
            canPlanSprint,
            canEditTickets,
            canEditTicketTeams,
            canTogglePlanning,
        },
        data: {
            teams,
            activeTeams,
            availableTeams,
            sprints,
            sprint,
            setSelectedSprintId,
            plannedBySprint,
            overviewPlannedBySprint,
            plannedTickets,
            visiblePlannedTickets,
            overviewBacklogTickets,
            editingTickets,
            selectedTeamId,
            isSprintsLoading,
            error,
            notification,
            setNotification,
            planningLocked,
            planningLockedBySprint,
            canDeleteSprint,
            isDeleting,
            deleteError,
        },
        view: {
            viewMode,
            setViewMode,
            search,
            setSearch,
            overviewTypeFilter,
            setOverviewTypeFilter,
            overviewStatusFilter,
            setOverviewStatusFilter,
            backlogStatusFilter,
            setBacklogStatusFilter,
            overviewFilterOpen,
            setOverviewFilterOpen,
            backlogFilterOpen,
            setBacklogFilterOpen,
            teamModalTicketId,
            setTeamModalTicketId,
            teamModalSelection,
            setTeamModalSelection,
            teamModalSearch,
            setTeamModalSearch,
            viewedTicket,
            setViewedTicket,
            ticketToEdit,
            setTicketToEdit,
            isFormOpen,
            setIsFormOpen,
            editingSprint,
            setEditingSprint,
            isDeleteOpen,
            setIsDeleteOpen,
        },
        actions: {
            openCreateForm,
            openEditForm,
            openDeleteDialog,
            handleSubmitSprint,
            handleDeleteSprint,
            moveTicket,
            updateTicketState,
            removeTeamAssignment,
            saveTeamAssignments,
            togglePlanningLock,
            retryLoad,
        },
    };
}
