import { useCallback, useEffect, useRef, useState } from "react";

import { useAuth } from "../authentication/authContext";
import type { LoginUser } from "../authentication/authenticationTypes";
import { updateTicket } from "../productBacklog/productBacklogApi";
import type { BacklogTicket } from "../productBacklog/productBacklogTypes";
import { getRemovedAssigneeNames } from "../../components/removalWarning/removedAssignees";
import useRemovalWarning from "../../components/removalWarning/useRemovalWarning";
import { getTeams, getUserSprintTeams } from "../teams/teamsApi";
import type { ApiTeam } from "../teams/teamsTypes";
import {
    createSprint,
    deleteSprint,
    getSprintOverviewData,
    getSprintPlanningBacklog,
    getSprintPlanningData,
    getSprintPlanningTicket,
    getSprints,
    updateSprint,
} from "./sprintPlanningApi";
import type { SprintPlanningBacklogFilters } from "./sprintPlanningApi";
import type { PlannedTicket, PlanningTeam, SprintDraft, SprintPayload } from "./sprintPlanningTypes";
import {
    getTodayDateInputValue,
    isCurrentOrFutureSprint,
    toSprintDraft,
    getTeamName,
} from "./sprintPlanningUtils";
import { trackAction } from "../../services/pendingActions";

// This hook coordinates Sprint Planning's data, UI state, and actions.
// It keeps the page component focused on rendering the overview or selected sprint,
// while handling loading, persistence, permissions, and sprint/ticket updates here.

// Keep the last planning context when navigating to another page in this tab.
const SELECTED_SPRINT_STORAGE_KEY = "scrumflow.sprintPlanning.selectedSprintId";
const SELECTED_SPRINT_ROLE_STORAGE_KEY = "scrumflow.sprintPlanning.selectedSprintRole";
const VIEW_MODE_STORAGE_KEY = "scrumflow.sprintPlanning.viewMode";
const VIEW_MODE_ROLE_STORAGE_KEY = "scrumflow.sprintPlanning.viewModeRole";

function getStoredSelection(key: string): number | null {
    const storedValue = sessionStorage.getItem(key);
    if (!storedValue) return null;
    const selectedId = Number(storedValue);
    return Number.isSafeInteger(selectedId) ? selectedId : null;
}

function getStoredSelectionForRole(role: LoginUser["role"] | undefined): number | null {
    if (sessionStorage.getItem(SELECTED_SPRINT_ROLE_STORAGE_KEY) !== (role ?? "anonymous")) {
        return null;
    }
    return getStoredSelection(SELECTED_SPRINT_STORAGE_KEY);
}

function getStoredViewMode(role: LoginUser["role"] | undefined): "overview" | "planning" {
    const storedMode = sessionStorage.getItem(VIEW_MODE_STORAGE_KEY);
    if (
        sessionStorage.getItem(VIEW_MODE_ROLE_STORAGE_KEY) === (role ?? "anonymous")
        && (storedMode === "overview" || storedMode === "planning")
    ) {
        return storedMode;
    }
    return role === "PRODUCT_OWNER" ? "overview" : "planning";
}

export default function useSprintPlanning(
    initialSprintId: number | null = null,
    initialViewMode?: "overview" | "planning"
) {
    const { permissions, user } = useAuth();
    const role = user?.role;
    // Keep permission checks here so UI actions and data updates use the same rules.
    const canEditTickets = Boolean(user);
    const canEditTicketTeams = Boolean(user);
    const isDeveloper = user?.role === "DEVELOPER";
    const canTogglePlanning = user?.role === "PRODUCT_OWNER";
    const canManageSprints = permissions.canCreateSprints;
    const canCreateSprint = canManageSprints;
    const canPlanSprint = permissions.canPlanSprints;

    // Keep source data and per-sprint plans separate so the overview can show several sprints at once.
    const [tickets, setTickets] = useState<BacklogTicket[]>([]);
    // Stores only the tickets returned by the Overview filter endpoint.
    // The original tickets state remains available for planning operations.
    const [overviewTickets, setOverviewTickets] = useState<BacklogTicket[]>([]);
    // True after the first answer (also a failed one), so empty messages
    // don't show before the tickets arrive.
    const [isBacklogLoaded, setIsBacklogLoaded] = useState(false);
    const [areSprintTicketsLoaded, setAreSprintTicketsLoaded] = useState(false);
    const overviewRequestId = useRef(0);
    const [overviewRefreshKey, setOverviewRefreshKey] = useState(0);
    const [teams, setTeams] = useState<PlanningTeam[]>([]);
    // The sprint whose teams and capacities are in `teams`. null: the teams
    // of the overview, which come without capacities.
    const [teamsSprintId, setTeamsSprintId] = useState<number | null>(null);
    const latestPlanningSprintId = useRef<number | null>(null);
    // Every team, deleted ones included: only for the names shown on tickets.
    // `teams` has just the teams of one sprint.
    const [allTeams, setAllTeams] = useState<ApiTeam[]>([]);
    const [areAllTeamsLoaded, setAreAllTeamsLoaded] = useState(false);
    const [sprints, setSprints] = useState<SprintDraft[]>([]);
    const [selectedSprintId, setSelectedSprintId] = useState<number | null>(
        () => initialViewMode === "overview" ? null : initialSprintId ?? getStoredSelectionForRole(role)
    );
    const [plannedBySprint, setPlannedBySprint] = useState<Record<number, PlannedTicket[]>>({});
    const [overviewCapacityBySprint, setOverviewCapacityBySprint] =
        useState<Record<number, number>>({});
    const [developerTeamBySprint, setDeveloperTeamBySprint] = useState<Record<number, number | null>>({});
    const developerTeamsRequestId = useRef(0);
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
    const [viewMode, setViewMode] = useState<"overview" | "planning">(
        () => initialViewMode ?? (initialSprintId !== null ? "planning" : getStoredViewMode(role))
    );
    const [planningLockedBySprint, setPlanningLockedBySprint] = useState<Record<number, boolean>>({});
    const [viewedTicket, setViewedTicket] = useState<BacklogTicket | null>(null);
    const [ticketToEdit, setTicketToEdit] = useState<BacklogTicket | null>(null);
    // Prevent an older ticket-detail response from replacing a newer selection.
    const ticketDetailRequestId = useRef(0);
    const [teamModalTicketId, setTeamModalTicketId] = useState<number | null>(null);
    const [teamModalSelection, setTeamModalSelection] = useState<number[]>([]);
    const [teamModalSearch, setTeamModalSearch] = useState("");
    const { confirmRemoval, removalWarning } = useRemovalWarning();
    // Tickets whose sprint or teams are being saved. The ref also stops a second
    // change made before the page is rendered again.
    const savingTicketIdsRef = useRef(new Set<number>());
    const [savingTicketIds, setSavingTicketIds] = useState<number[]>([]);
    const [overviewFilterOpen, setOverviewFilterOpen] = useState(false);
    const [backlogFilterOpen, setBacklogFilterOpen] = useState(false);
    const [overviewTypeFilter, setOverviewTypeFilter] = useState<string[]>([]);
    const [overviewStatusFilter, setOverviewStatusFilter] = useState<string[]>([]);
    const [overviewEstimateFilter, setOverviewEstimateFilter] = useState<string[]>([]);
    const [overviewPriorityFilter, setOverviewPriorityFilter] = useState<string[]>([]);
    const [backlogStatusFilter, setBacklogStatusFilter] = useState<string[]>([]);
    const [backlogTypeFilter, setBacklogTypeFilter] = useState<string[]>([]);
    const [backlogTeamFilter, setBacklogTeamFilter] = useState<string[]>([]);
    const [backlogEstimateFilter, setBacklogEstimateFilter] = useState<string[]>([]);
    const [backlogPriorityFilter, setBacklogPriorityFilter] = useState<string[]>([]);
    const [filteredBacklog, setFilteredBacklog] = useState<PlannedTicket[] | null>(null);
    const backlogRequestId = useRef(0);

    // Load the shared backlog and team list alongside this sprint's planned tickets.
    const loadPlanningData = useCallback(async (sprintId: number) => {
        latestPlanningSprintId.current = sprintId;
        setError("");
        try {
            const data = await getSprintPlanningData(sprintId);
            // Another sprint was opened meanwhile.
            if (latestPlanningSprintId.current !== sprintId) return;
            setTickets(data.tickets);
            setTeams(data.teams);
            setTeamsSprintId(sprintId);
            // Index plans by sprint so switching views does not discard already loaded sprint data.
            setPlannedBySprint((current) => ({
                ...current,
                [sprintId]: data.plannedTickets.map((ticket) => ({
                    ticket,
                    teamIds: ticket.teams,
                })),
            }));
        } catch (loadError) {
            if (latestPlanningSprintId.current !== sprintId) return;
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
            const currentAndFutureSprints = loadedSprints.filter(isCurrentOrFutureSprint);
            setSprints(loadedSprints);
            // Keep the role's valid selection; otherwise open the active sprint by default.
            setSelectedSprintId((current) =>
                currentAndFutureSprints.some((item) => item.id === current)
                    ? current
                    : viewMode === "planning"
                        ? currentAndFutureSprints.find((item) => item.status === "Active")?.id
                        ?? currentAndFutureSprints.find((item) => item.status === "Planning")?.id
                        ?? currentAndFutureSprints[0]?.id
                        ?? null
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

        try {
            const memberships = await Promise.all(sprints.map(async (item) => {
                const userTeams = await getUserSprintTeams(user.id, item.id);
                return [item.id, userTeams[0]?.id ?? null] as const;
            }));
            if (developerTeamsRequestId.current !== requestId) return;
            setDeveloperTeamBySprint(Object.fromEntries(memberships));
        } catch (loadError) {
            if (developerTeamsRequestId.current !== requestId) return;
            // No team in any sprint, so the page doesn't wait for it forever.
            setDeveloperTeamBySprint(
                Object.fromEntries(sprints.map((item) => [item.id, null]))
            );
            setError(
                loadError instanceof Error
                    ? loadError.message
                    : "Failed to load your sprint team assignments."
            );
        }
    }, [isDeveloper, sprints, user?.id]);

    const loadAllTeams = useCallback(async () => {
        try {
            setAllTeams(await getTeams({ includeInactive: true }));
        } catch (loadError) {
            setError(
                loadError instanceof Error ? loadError.message : "Failed to load teams."
            );
        } finally {
            setAreAllTeamsLoaded(true);
        }
    }, []);

    useEffect(() => {
        void loadSprints();
    }, [loadSprints]);

    useEffect(() => {
        void loadAllTeams();
    }, [loadAllTeams]);

    useEffect(() => {
        void loadDeveloperTeams();
    }, [loadDeveloperTeams]);

    useEffect(() => {
        if (viewMode !== "overview" || sprints.length === 0) return;

        const activeSprint =
            sprints.find((s) => s.status === "Active") ?? sprints[0] ?? null;
        // A sprint was opened before the overview finished loading.
        let cancelled = false;

        const currentAndFutureSprintIds = sprints
            .filter(isCurrentOrFutureSprint)
            .map((item) => item.id);
        void getSprintOverviewData(activeSprint?.id ?? null, currentAndFutureSprintIds)
            .then((data) => {
                if (cancelled) return;
                setTickets(data.backlogTickets);
                setPlannedBySprint(data.plannedBySprint);
                setOverviewCapacityBySprint(data.capacityBySprint);
                setTeams(data.teams);
                setTeamsSprintId(null);
            })
            .catch((loadError) => {
                if (cancelled) return;
                setError(
                    loadError instanceof Error
                        ? loadError.message
                        : "Failed to load sprint overview."
                );
            })
            .finally(() => {
                if (!cancelled) setAreSprintTicketsLoaded(true);
            });

        return () => {
            cancelled = true;
        };
    }, [sprints, viewMode]);
    // Fetch filtered backlog tickets from the backend for the Overview.
    // A short delay prevents a request on every individual search keystroke
    // (not needed for the first load).
    useEffect(() => {
        if (viewMode !== "overview" || sprints.length === 0) return;

        const requestId = ++overviewRequestId.current;

        const filters: SprintPlanningBacklogFilters = {
            search,
            type: overviewTypeFilter,
            status: overviewStatusFilter,
            priorityLevel: overviewPriorityFilter,
            estimate: overviewEstimateFilter,
            sprint: "none",
            done: false,
        };

        const timeoutId = window.setTimeout(() => {
            void getSprintPlanningBacklog(filters)
                .then((result) => {
                    // Ignore older responses if the user has changed filters.
                    if (overviewRequestId.current !== requestId) return;
                    setOverviewTickets(result);
                })
                .catch((loadError) => {
                    if (overviewRequestId.current !== requestId) return;
                    setError(
                        loadError instanceof Error
                            ? loadError.message
                            : "Failed to load filtered backlog tickets."
                    );
                })
                .finally(() => {
                    if (overviewRequestId.current === requestId) setIsBacklogLoaded(true);
                });
        }, isBacklogLoaded ? 300 : 0);

        return () => {
            window.clearTimeout(timeoutId);
        };
    }, [
        viewMode,
        sprints.length,
        search,
        overviewTypeFilter,
        overviewStatusFilter,
        overviewPriorityFilter,
        overviewEstimateFilter,
        overviewRefreshKey,
    ]);

    useEffect(() => {
        if (selectedSprintId === null) {
            sessionStorage.removeItem(SELECTED_SPRINT_STORAGE_KEY);
            sessionStorage.removeItem(SELECTED_SPRINT_ROLE_STORAGE_KEY);
            return;
        }
        sessionStorage.setItem(SELECTED_SPRINT_STORAGE_KEY, String(selectedSprintId));
        sessionStorage.setItem(SELECTED_SPRINT_ROLE_STORAGE_KEY, role ?? "anonymous");
    }, [role, selectedSprintId]);

    // Persist view mode separately: returning to the overview should not reopen the last sprint.
    useEffect(() => {
        sessionStorage.setItem(VIEW_MODE_STORAGE_KEY, viewMode);
        sessionStorage.setItem(VIEW_MODE_ROLE_STORAGE_KEY, role ?? "anonymous");
    }, [role, viewMode]);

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

    const plannedCache = selectedSprintId === null ? undefined : plannedBySprint[selectedSprintId];
    const hasBacklogFilters =
        (backlogTypeFilter.length + backlogStatusFilter.length + backlogTeamFilter.length
            + backlogEstimateFilter.length + backlogPriorityFilter.length) > 0;

    useEffect(() => {
        const requestId = ++backlogRequestId.current;
        if (viewMode !== "planning" || selectedSprintId === null || !hasBacklogFilters) {
            setFilteredBacklog(null);
            return;
        }
        const timeoutId = window.setTimeout(() => {
            void getSprintPlanningBacklog({
                sprint: selectedSprintId,
                type: backlogTypeFilter,
                status: backlogStatusFilter,
                priorityLevel: backlogPriorityFilter,
                estimate: backlogEstimateFilter,
                team: backlogTeamFilter,
            })
                .then((result) => {
                    if (backlogRequestId.current !== requestId) return;
                    setFilteredBacklog(result.map((ticket) => ({ ticket, teamIds: ticket.teams })));
                })
                .catch((loadError) => {
                    if (backlogRequestId.current !== requestId) return;
                    setError(loadError instanceof Error ? loadError.message : "Failed to filter sprint tickets.");
                });
        }, 300);
        return () => window.clearTimeout(timeoutId);
    }, [
        viewMode, selectedSprintId, hasBacklogFilters,
        backlogTypeFilter, backlogStatusFilter, backlogTeamFilter,
        backlogEstimateFilter, backlogPriorityFilter,
        plannedCache,
    ]);

    // Derive the selected sprint's view from cached data, and build the overview backlog by excluding planned tickets.
    const sprint = sprints.find((item) => item.id === selectedSprintId) ?? null;
    const plannedTickets = (selectedSprintId === null ? [] : plannedBySprint[selectedSprintId] ?? [])
        .slice()
        .sort((a, b) => a.ticket.priority - b.ticket.priority || a.ticket.id - b.ticket.id);
    // The selected sprint's tickets and teams have arrived from the backend,
    // so empty states and points can be shown (before that they'd be wrong).
    const isSprintPlanLoaded =
        selectedSprintId !== null && plannedBySprint[selectedSprintId] !== undefined
        && teamsSprintId === selectedSprintId
        && areAllTeamsLoaded
        // A developer only sees their team's tickets, so wait for the team too.
        && (!isDeveloper || developerTeamBySprint[selectedSprintId] !== undefined);
    // The same for the overview: the backlog and the tickets of the sprints.
    const isOverviewLoaded = sprints.length === 0
        ? !isSprintsLoading
        : isBacklogLoaded && areSprintTicketsLoaded && areAllTeamsLoaded;
    const selectedDeveloperTeamId = selectedSprintId === null
        ? null
        : developerTeamBySprint[selectedSprintId] ?? null;
    const visiblePlannedTickets = plannedTickets;
    const backlogTickets = (hasBacklogFilters && filteredBacklog ? filteredBacklog : plannedTickets)
        .slice()
        .sort((a, b) => a.ticket.priority - b.ticket.priority || a.ticket.id - b.ticket.id);
    const overviewPlannedBySprint = plannedBySprint;
    const availableTeams = teams;
    const activeTeams = availableTeams
        .filter((team) => team.is_active)
        .sort((a, b) => {
            if (selectedDeveloperTeamId === null) return 0;
            if (a.id === selectedDeveloperTeamId) return -1;
            if (b.id === selectedDeveloperTeamId) return 1;
            return 0;
        });
    const plannedTicketIds = new Set(plannedTickets.map(({ ticket }) => ticket.id));
    const overviewBacklogTickets = overviewTickets
        .filter((ticket) => !plannedTicketIds.has(ticket.id))
        .sort((a, b) => a.priority - b.priority || a.id - b.id);
    const editingTickets = Array.from(new Map(
        [
            ...tickets,
            ...Object.values(plannedBySprint).flat().map(({ ticket }) => ticket),
        ].map((ticket) => [ticket.id, ticket])
    ).values());
    const canDeleteSprint = canManageSprints
        && sprint !== null
        && sprint.startDate > getTodayDateInputValue();
    const planningLocked = sprint !== null
        ? planningLockedBySprint[sprint.id] === true
        : false;

    // Moves a ticket to the list of its sprint, or of the backlog.
    const placeTicketInSprint = (movedTicket: BacklogTicket) => {
        const destinationSprintId = movedTicket.sprint;
        setPlannedBySprint((current) => {
            // Remove the ticket from every cached sprint before adding it to its destination.
            const next = Object.fromEntries(
                Object.entries(current).map(([id, planned]) => [
                    id,
                    planned.filter((item) => item.ticket.id !== movedTicket.id),
                ])
            ) as Record<number, PlannedTicket[]>;
            if (destinationSprintId !== null) {
                next[destinationSprintId] = [
                    ...(next[destinationSprintId] ?? []),
                    { ticket: movedTicket, teamIds: movedTicket.teams },
                ].sort((a, b) => a.ticket.priority - b.ticket.priority || a.ticket.id - b.ticket.id);
            }
            return next;
        });
        setTickets((current) => {
            const others = current.filter((item) => item.id !== movedTicket.id);
            return destinationSprintId !== null
                ? others
                : [...others, movedTicket]
                    .sort((a, b) => a.priority - b.priority || a.id - b.id);
        });
    };

    const updateTicketState = (updatedTicket: BacklogTicket) => {
        // The sprint can be changed in Edit Ticket.
        if (
            ticketToEdit?.id === updatedTicket.id
            && ticketToEdit.sprint !== updatedTicket.sprint
        ) {
            placeTicketInSprint(updatedTicket);
            setOverviewRefreshKey((current) => current + 1);
            return;
        }
        // A ticket can appear in the backlog and in any sprint cache; keep every copy in sync after edits.
        setTickets((current) => current.map((ticket) =>
            ticket.id === updatedTicket.id ? updatedTicket : ticket
        ));
        // Keep the Overview results synchronised with ticket updates.
        setOverviewTickets((current) =>
            current.map((ticket) =>
                ticket.id === updatedTicket.id ? updatedTicket : ticket
            )
        );
        setPlannedBySprint((current) => Object.fromEntries(
            Object.entries(current).map(([sprintId, planned]) => [
                Number(sprintId),
                planned.map((item) => item.ticket.id === updatedTicket.id
                    ? { ticket: updatedTicket, teamIds: updatedTicket.teams }
                    : item
                ),
            ])
        ) as Record<number, PlannedTicket[]>);
        setOverviewRefreshKey((current) => current + 1);
    };
    // Fetch the latest ticket details before opening the View Ticket modal.
    const openViewTicket = async (ticket: BacklogTicket) => {
        const requestId = ++ticketDetailRequestId.current;

        setViewedTicket(null);
        setNotification(null);

        try {
            const latestTicket = await trackAction(getSprintPlanningTicket(ticket.id));

            // Ignore the response if another ticket was selected while loading.
            if (ticketDetailRequestId.current !== requestId) return;

            setViewedTicket(latestTicket);
        } catch (loadError) {
            if (ticketDetailRequestId.current !== requestId) return;

            setNotification({
                type: "error",
                message: loadError instanceof Error
                    ? loadError.message
                    : "Unable to load ticket details.",
            });
        }
    };

    // Fetch the latest ticket details before opening the Edit Ticket modal.
    const openEditTicket = async (ticket: BacklogTicket) => {
        const requestId = ++ticketDetailRequestId.current;

        setTicketToEdit(null);
        setNotification(null);

        try {
            const latestTicket = await trackAction(getSprintPlanningTicket(ticket.id));

            // Ignore the response if another ticket was selected while loading.
            if (ticketDetailRequestId.current !== requestId) return;

            // Close View Ticket and open Edit Ticket together after the API response.
            setViewedTicket(null);
            setTicketToEdit(latestTicket);
        } catch (loadError) {
            if (ticketDetailRequestId.current !== requestId) return;

            setNotification({
                type: "error",
                message: loadError instanceof Error
                    ? loadError.message
                    : "Unable to load ticket details for editing.",
            });
        }
    };

    const findTicket = (ticketId: number) =>
        tickets.find((item) => item.id === ticketId)
        ?? Object.values(plannedBySprint)
            .flat()
            .find((item) => item.ticket.id === ticketId)?.ticket;

    const setTicketSaving = (ticketId: number, isSaving: boolean) => {
        if (isSaving) savingTicketIdsRef.current.add(ticketId);
        else savingTicketIdsRef.current.delete(ticketId);
        setSavingTicketIds([...savingTicketIdsRef.current]);
    };

    const updateTeamAssignments = async (
        ticketId: number,
        getTeamIds: (ticket: BacklogTicket) => number[],
        notifyNoChange = false
    ) => {
        if (!canEditTicketTeams || savingTicketIdsRef.current.has(ticketId)) return false;
        setTicketSaving(ticketId, true);
        try {
            // The ticket may have changed since the page was loaded.
            const ticket = await getSprintPlanningTicket(ticketId);
            const teamIds = getTeamIds(ticket);
            if (isDeveloper && selectedDeveloperTeamId !== null) {
                const ownsTicket = ticket.teams.includes(selectedDeveloperTeamId);
                const unassignedToOwnTeam = ticket.teams.length === 0
                    && teamIds.length === 1
                    && teamIds[0] === selectedDeveloperTeamId;
                if (!ownsTicket && !unassignedToOwnTeam) return false;
            }
            const teamsChanged = teamIds.length !== ticket.teams.length
                || teamIds.some((id) => !ticket.teams.includes(id));
            if (!teamsChanged) {
                updateTicketState(ticket);
                if (notifyNoChange) {
                    setNotification({ type: "success", message: "Team assignments updated." });
                }
                return true;
            }
            if (teamsChanged) {
                const confirmed = await confirmRemoval({
                    title: "Remove assignees?",
                    confirmLabel: "Change Teams",
                    ticketTitle: ticket.title,
                    assigneeNames: await getRemovedAssigneeNames(
                        ticket.assignees, teamIds, ticket.sprint
                    ),
                });
                if (!confirmed) return false;
            }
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
        } finally {
            setTicketSaving(ticketId, false);
        }
    };

    const removeTeamAssignment = (ticketId: number, teamId: number) => {
        if (!canEditTicketTeams) return;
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
        void updateTeamAssignments(ticketId, (ticket) =>
            ticket.teams.filter((id) => id !== teamId)
        );
    };

    const assignTicketToTeam = async (
        ticketId: number,
        targetTeamId: number,
        sourceTeamId: number | null
    ) => {
        if (!canEditTicketTeams || planningLocked) return false;
        if (
            isDeveloper
            && selectedDeveloperTeamId !== null
            && sourceTeamId === null
            && targetTeamId !== selectedDeveloperTeamId
        ) return false;
        return updateTeamAssignments(ticketId, (freshTicket) => {
            if (sourceTeamId === null) {
                return freshTicket.teams.includes(targetTeamId)
                    ? freshTicket.teams
                    : [...freshTicket.teams, targetTeamId];
            }
            if (
                freshTicket.teams.includes(targetTeamId)
                || !freshTicket.teams.includes(sourceTeamId)
            ) return freshTicket.teams;
            return [
                ...freshTicket.teams.filter((teamId) => teamId !== sourceTeamId),
                targetTeamId,
            ];
        });
    };

    const saveTeamAssignments = async () => {
        if (!canEditTicketTeams || teamModalTicketId === null) return;
        const succeeded = await updateTeamAssignments(
            teamModalTicketId,
            () => teamModalSelection,
            true
        );
        if (succeeded) setTeamModalTicketId(null);
    };

    // While planning is closed, no ticket can enter or leave the sprint.
    const getSprintMoveError = (from: number | null, to: number | null) =>
        [from, to].some((id) => id !== null && planningLockedBySprint[id])
            ? "Open planning before moving tickets to or from this sprint."
            : undefined;

    const moveTicket = async (
        ticketId: number,
        destinationSprintId: number | null,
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
        const sprintMoveError = getSprintMoveError(sourceSprint, destinationSprintId);
        if (sprintMoveError) {
            setNotification({ type: "error", message: sprintMoveError });
            return;
        }
        if (destinationSprintId !== null && sourceSprint === destinationSprintId) return;

        if (!findTicket(ticketId)) return;
        if (savingTicketIdsRef.current.has(ticketId)) {
            setNotification({
                type: "error",
                message: "This ticket is still being saved. Try again in a moment.",
            });
            return;
        }
        setNotification(null);
        setTicketSaving(ticketId, true);
        try {
            if (destinationSprintId !== null) {
                // The ticket may have changed since the page was loaded.
                const ticket = await getSprintPlanningTicket(ticketId);
                const sprintTeams = await getTeams({ sprint: destinationSprintId });
                const isInSprint = (teamId: number) =>
                    sprintTeams.some((team) => team.id === teamId);
                const confirmed = await confirmRemoval({
                    title: "Change sprint?",
                    confirmLabel: "Change Sprint",
                    ticketTitle: ticket.title,
                    sprintName: sprints.find((item) => item.id === destinationSprintId)?.name,
                    teamNames: ticket.teams
                        .filter((id) => !isInSprint(id))
                        .map((id) => getTeamName(id, allTeams)),
                    assigneeNames: await getRemovedAssigneeNames(
                        ticket.assignees, ticket.teams.filter(isInSprint), destinationSprintId
                    ),
                });
                if (!confirmed) return;
            }
            // The backend removes the teams and assignees that don't fit the sprint.
            const updatedTicket = await updateTicket(ticketId, { sprint: destinationSprintId });
            // Fetch the latest backlog using the currently selected Overview filters.
            setOverviewRefreshKey((current) => current + 1);
            placeTicketInSprint(updatedTicket);
            if (destinationSprintId === null) {
                setNotification({ type: "success", message: "Ticket returned to backlog." });
            } else {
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
        } finally {
            setTicketSaving(ticketId, false);
        }
    };

    const openCreateForm = () => {
        if (!canManageSprints) return;
        setNotification(null);
        setEditingSprint(null);
        setIsFormOpen(true);
    };

    const openEditForm = () => {
        if (!canManageSprints) return;
        setNotification(null);
        setEditingSprint(sprint);
        setIsFormOpen(true);
    };

    const openDeleteDialog = () => {
        if (!canManageSprints) return;
        setDeleteError("");
        setNotification(null);
        setIsDeleteOpen(true);
    };

    const handleSubmitSprint = async (payload: SprintPayload) => {
        if (!canManageSprints) {
            throw new Error("You do not have permission to manage sprints.");
        }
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
        if (!canManageSprints || isDeleting || selectedSprintId === null) return;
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
            // Go back to the overview instead of opening another sprint (S5-U8).
            setSelectedSprintId(null);
            setViewMode("overview");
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
        void loadAllTeams();
    };

    return {
        permissions: {
            canCreateSprint,
            canManageSprints,
            canPlanSprint,
            canEditTickets,
            canEditTicketTeams,
            canTogglePlanning,
            canViewTeamDetails: true,
            isDeveloper,
        },
        data: {
            teams,
            activeTeams,
            availableTeams,
            allTeams,
            removalWarning,
            savingTicketIds,
            sprints,
            sprint,
            setSelectedSprintId,
            plannedBySprint,
            overviewPlannedBySprint,
            plannedTickets,
            visiblePlannedTickets,
            backlogTickets,
            overviewBacklogTickets,
            editingTickets,
            availableEstimateValues: tickets.map(
                (ticket: BacklogTicket) => ticket.estimate_points
            ),
            isSprintsLoading,
            isSprintPlanLoaded,
            isOverviewLoaded,
            error,
            notification,
            setNotification,
            planningLocked,
            planningLockedBySprint,
            overviewCapacityBySprint,
            selectedDeveloperTeamId,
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
            overviewEstimateFilter,
            setOverviewEstimateFilter,
            overviewPriorityFilter,
            setOverviewPriorityFilter,
            backlogStatusFilter,
            setBacklogStatusFilter,
            backlogTypeFilter, setBacklogTypeFilter,
            backlogTeamFilter, setBacklogTeamFilter,
            backlogEstimateFilter, setBacklogEstimateFilter,
            backlogPriorityFilter, setBacklogPriorityFilter,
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
            getSprintMoveError,
            removeTeamAssignment,
            assignTicketToTeam,
            saveTeamAssignments,
            togglePlanningLock,
            retryLoad,
            openViewTicket,
            openEditTicket,
        },
    };
}
