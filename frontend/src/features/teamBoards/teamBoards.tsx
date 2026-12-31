import { useEffect, useMemo, useRef, useState, useCallback } from "react";

import { getMemberships, getTeamCapacities, getTeams, getUserSprintTeams } from "../teams/teamsApi";
import type { ApiMembership, ApiTeamCapacity, ApiTeamShort } from "../teams/teamsApi";
import { getSprints } from "../sprintPlanning/sprintPlanningApi";
import type { ApiSprint } from "../sprintPlanning/sprintPlanningTypes";
import { getUsers } from "../users/usersApi";
import type { ApiUser } from "../users/usersTypes";
import ColumnGrid from "../../components/column/columnGrid";
import BoardColumn, { boardColumns } from "./components/boardColumn/boardColumn";
import TicketDetails from "./components/ticketDetails/ticketDetails";
import EditTicket from "./components/editTicket/editTicket";
import {
    getRunningWarning,
    getTeamBoardTickets,
    getTeamBoardTicket,
    updateTeamBoardTicket,
    updateTeamBoardTicketStatus,
} from "./teamBoardsApi";
import type { UpdateTeamBoardTicketPayload } from "./teamBoardsApi";
import {
    mapApiSprintToBoardSprint,
    mapApiTicketToBoardTicket,
} from "./teamBoardsData";
import type {
    ApiBoardTicket,
    BoardSprint,
    BoardTeam,
    BoardTicket,
    BoardTicketStatus,
} from "./teamBoardsTypes";
import type { ApiTeam } from "../teams/teamsTypes";
import { useAuth } from "../authentication/authContext";
import styles from "./teamBoards.module.css";
import CapacityBar from "./components/capacityBar/capacityBar";
import { LockIcon } from "../../components/icons/Icons";
import LoadingSpinner from "../../components/loadingSpinner/loadingSpinner";
import ServerError from "../../components/serverError/serverError";
import SprintSelect from "../../components/sprintSelect/sprintSelect";
import { trackAction } from "../../services/pendingActions";

interface TeamBoardsProps {
    initialSprintId?: number | null;
    initialTeamId?: number | null;
}

export default function TeamBoards({
    initialSprintId = null,
    initialTeamId = null,
}: TeamBoardsProps) {
    const { user, permissions } = useAuth();
    const canMoveTeamBoardTickets = permissions.canMoveTeamBoardTickets;
    const [apiTeams, setApiTeams] = useState<ApiTeam[]>([]);
    const [allTeams, setAllTeams] = useState<ApiTeam[]>([]);
    const [sprints, setSprints] = useState<BoardSprint[]>([]);
    // The same sprints as the backend returns them, for the sprint select.
    const [sprintOptions, setSprintOptions] = useState<ApiSprint[]>([]);
    const [users, setUsers] = useState<ApiUser[]>([]);
    const [memberships, setMemberships] = useState<ApiMembership[]>([]);
    const [capacities, setCapacities] = useState<ApiTeamCapacity[]>([]);
    const [tickets, setTickets] = useState<BoardTicket[]>([]);
    const [userSprintTeam, setUserSprintTeam] = useState<ApiTeamShort | null>(null);
    const [selectedTeamId, setSelectedTeamId] = useState<number | null>(null);
    const [selectedSprintId, setSelectedSprintId] = useState<number | null>(null);
    const [selectedTicketId, setSelectedTicketId] = useState<number | null>(null);
    const [isEditingTicket, setIsEditingTicket] = useState(false);
    const [refreshKey, setRefreshKey] = useState(0);
    const [draggedTicketId, setDraggedTicketId] = useState<number | null>(null);
    const [isBaseDataLoaded, setIsBaseDataLoaded] = useState(false);
    const [isRefreshingBaseData, setIsRefreshingBaseData] = useState(false);
    const [isLoading, setIsLoading] = useState(true);
    const [hasLoadedBoard, setHasLoadedBoard] = useState(false);
    // What the board showed last. It stays on the page, locked, while another
    // sprint or team loads, so everything changes at the same time.
    const [lastLoadedBoard, setLastLoadedBoard] = useState<{
        sprint: BoardSprint | null;
        teams: ApiTeam[];
        teamId: number | null;
        tickets: BoardTicket[];
        plannedPoints: number;
        donePoints: number;
        capacityPoints: number;
        runningWarning: string;
    } | null>(null);
    const isBoardLoading = isLoading && !hasLoadedBoard;
    // Later loads (another sprint or team) keep the header on the page.
    const isFirstLoad = isBoardLoading && lastLoadedBoard === null;
    const [loadError, setLoadError] = useState("");
    const [statusError, setStatusError] = useState("");
    const [runningWarning, setRunningWarning] = useState("");
    const [parentError, setParentError] = useState("");
    const actionError = statusError || parentError;
    // The error is then the only thing under the title.
    const hasLoadFailed = loadError !== "";
    const [resolvedParentTicket, setResolvedParentTicket] =
        useState<ApiBoardTicket | null>(null);
    const [updatingTicketIds, setUpdatingTicketIds] = useState<Set<number>>(
        () => new Set()
    );
    const [teamLookupSprintId, setTeamLookupSprintId] = useState<number | null>(null);
    // The sprint whose teams are in apiTeams (teams are per sprint, TEAM-5a).
    const [teamsSprintId, setTeamsSprintId] = useState<number | null>(null);
    const selectedSprintIdRef = useRef<number | null>(initialSprintId);
    const selectedTeamIdRef = useRef<number | null>(initialTeamId);
    const usersRef = useRef<ApiUser[]>([]);
    const allTeamsRef = useRef<ApiTeam[]>([]);
    usersRef.current = users;
    allTeamsRef.current = allTeams;
    const [isOpeningEdit, setIsOpeningEdit] = useState(false);

    const isDeveloper = user?.role === "DEVELOPER";
    const plannedPoints = useMemo(
        () => tickets.reduce((sum, ticket) => sum + (ticket.estimatePoints ?? 0), 0),
        [tickets]
    );

    const refreshData = () => {
        setIsRefreshingBaseData(true);
        setIsLoading(true);
        setTeamsSprintId(null);
        setTeamLookupSprintId(null);
        setRefreshKey((current) => current + 1);
    };

    const applyFreshTicket = useCallback((fresh: ApiBoardTicket): boolean => {
        const teamId = selectedTeamIdRef.current;
        const stillOnBoard =
            fresh.sprint === selectedSprintIdRef.current &&
            teamId !== null &&
            fresh.teams.includes(teamId);
        setTickets((current) => {
            const index = current.findIndex((ticket) => ticket.id === fresh.id);
            if (index < 0) return current;
            if (!stillOnBoard) return current.filter((ticket) => ticket.id !== fresh.id);
            const next = [...current];
            next[index] = mapApiTicketToBoardTicket(
                fresh,
                allTeamsRef.current,
                usersRef.current
            );
            return next;
        });
        return stillOnBoard;
    }, []);

    useEffect(() => {
        let cancelled = false;

        async function loadBoardOptions() {
            try {
                const [apiSprints, loadedUsers, loadedTeams] = await Promise.all([
                    getSprints(),
                    getUsers(),
                    getTeams({ includeInactive: true }),
                ]);
                if (cancelled) return;

                setSprints(apiSprints.map((sprint) => mapApiSprintToBoardSprint(sprint)));
                setSprintOptions(apiSprints);
                setUsers(loadedUsers);
                setAllTeams(loadedTeams);
                const initialSprint =
                    apiSprints.find((sprint) => sprint.status === "Active") ??
                    apiSprints
                        .filter((sprint) => sprint.status === "Planning")
                        .sort(
                            (a, b) =>
                                new Date(a.start_date).getTime() -
                                new Date(b.start_date).getTime()
                        )[0] ??
                    apiSprints
                        .filter((sprint) => sprint.status === "Finished")
                        .sort(
                            (a, b) =>
                                new Date(b.end_date).getTime() -
                                new Date(a.end_date).getTime()
                        )[0] ??
                    apiSprints[0];

                const currentSprintId = selectedSprintIdRef.current;
                const nextSprintId = apiSprints.some(
                    (sprint) => sprint.id === currentSprintId
                )
                    ? currentSprintId
                    : initialSprint?.id ?? null;
                selectedSprintIdRef.current = nextSprintId;
                setSelectedSprintId(nextSprintId);
                setIsBaseDataLoaded(true);
                if (apiSprints.length === 0) setIsLoading(false);
            } catch (loadError) {
                if (cancelled) return;
                setLastLoadedBoard(null);
                setLoadError(
                    loadError instanceof Error
                        ? loadError.message
                        : "Failed to load team board data."
                );
                setIsBaseDataLoaded(true);
                setIsLoading(false);
            } finally {
                if (!cancelled) setIsRefreshingBaseData(false);
            }
        }

        void loadBoardOptions();
        return () => {
            cancelled = true;
        };
    }, [refreshKey]);

    useEffect(() => {
        const refreshOnReturn = () => {
            if (document.visibilityState === "visible") {
                refreshData();
            }
        };

        window.addEventListener("focus", refreshOnReturn);
        document.addEventListener("visibilitychange", refreshOnReturn);
        return () => {
            window.removeEventListener("focus", refreshOnReturn);
            document.removeEventListener("visibilitychange", refreshOnReturn);
        };
    }, []);

    // Load only the teams that are part of the selected sprint (S4-F2).
    useEffect(() => {
        if (!isBaseDataLoaded || selectedSprintId === null) return;
        const sprintId = selectedSprintId;
        let cancelled = false;

        async function loadSprintTeams() {
            try {
                const sprintTeams = await getTeams({ sprint: sprintId });
                if (cancelled) return;
                setApiTeams(sprintTeams);
                setTeamsSprintId(sprintId);
            } catch (loadError) {
                if (cancelled) return;
                setLastLoadedBoard(null);
                setLoadError(
                    loadError instanceof Error
                        ? loadError.message
                        : "Failed to load the teams of this sprint."
                );
                setIsLoading(false);
            }
        }

        void loadSprintTeams();
        return () => {
            cancelled = true;
        };
    }, [isBaseDataLoaded, refreshKey, selectedSprintId]);

    useEffect(() => {
        if (!isBaseDataLoaded) return;
        if (selectedSprintId === null || !isDeveloper || !user) {
            setUserSprintTeam(null);
            setTeamLookupSprintId(null);
            // With a sprint, the board is still loading its teams and tickets.
            if (selectedSprintId === null) setIsLoading(false);
            return;
        }
        const sprintId = selectedSprintId;
        const userId = user.id;
        let cancelled = false;

        async function loadUserTeam() {
            setIsLoading(true);
            setLoadError("");
            setStatusError("");
            setUserSprintTeam(null);
            setTeamLookupSprintId(null);

            try {
                const teams = await getUserSprintTeams(userId, sprintId);

                if (cancelled) return;

                const team = teams[0] ?? null;
                setUserSprintTeam(team);
                setTeamLookupSprintId(sprintId);
                if (!team) setIsLoading(false);
            } catch (loadError) {
                if (cancelled) return;

                setLastLoadedBoard(null);
                setLoadError(
                    loadError instanceof Error
                        ? loadError.message
                        : "Failed to load your team."
                );

                setIsLoading(false);
            }
        }

        void loadUserTeam();

        return () => {
            cancelled = true;
        };
    }, [isBaseDataLoaded, isDeveloper, refreshKey, selectedSprintId, user?.id]);

    // The teams of the selected sprint, and for a developer also their own one.
    const areTeamsLoaded =
        selectedSprintId !== null &&
        teamsSprintId === selectedSprintId &&
        (!isDeveloper || teamLookupSprintId === selectedSprintId);

    // Keep the selected team if it's in this sprint too. Otherwise open the
    // developer's own team, or the first one (S5-U9).
    useEffect(() => {
        if (!areTeamsLoaded) return;
        const nextTeam =
            apiTeams.find((team) => team.id === selectedTeamIdRef.current) ??
            apiTeams.find((team) => team.id === userSprintTeam?.id) ??
            apiTeams[0];
        if (!nextTeam) return;
        selectedTeamIdRef.current = nextTeam.id;
        setSelectedTeamId(nextTeam.id);
    }, [apiTeams, areTeamsLoaded, userSprintTeam]);

    const selectedTeam: BoardTeam | null = useMemo(() => {
        const team = apiTeams.find((item) => item.id === selectedTeamId) ?? null;
        if (!team) return null;
        return {
            id: team.id,
            name: team.name,
            availablePoints: capacities.find(
                (capacity) => capacity.team === team.id
            )?.capacity_points ?? 0,
        };
    }, [
        apiTeams,
        capacities,
        selectedTeamId,
    ]);
    // const canMoveTickets =
    //     canMoveTeamBoardTickets &&
    //     (!isDeveloper ||
    //         (teamLookupSprintId === selectedSprintId &&
    //             userSprintTeam?.id === selectedTeam?.id));

    // A finished sprint is kept as it was: nothing on its board can change.
    const isFinishedSprint =
        sprints.find((sprint) => sprint.id === selectedSprintId)?.state === "Finished";
    const sprintNames = useMemo(
        () => new Map(sprints.map((sprint) => [sprint.id, sprint.name])),
        [sprints]
    );

    const canMoveTickets =
        canMoveTeamBoardTickets &&
        !isFinishedSprint &&
        teamLookupSprintId === selectedSprintId &&
        userSprintTeam?.id === selectedTeam?.id;

    useEffect(() => {
        if (
            isRefreshingBaseData ||
            !isBaseDataLoaded ||
            selectedSprintId === null ||
            !areTeamsLoaded
        ) {
            return;
        }
        if (selectedTeam === null) {
            // The team to open is being chosen (see above).
            if (apiTeams.length > 0) return;
            setMemberships([]);
            setCapacities([]);
            setTickets([]);
            setIsLoading(false);
            setHasLoadedBoard(true);
            return;
        }
        const teamId = selectedTeam.id;
        const sprintId = selectedSprintId;

        let cancelled = false;

        async function loadSelectedBoard() {
            setIsLoading(true);
            setLoadError("");
            setStatusError("");

            try {
                const [loadedMemberships, loadedCapacities, apiTickets, loadedWarning] =
                    await Promise.all([
                        getMemberships(undefined, sprintId),
                        getTeamCapacities(sprintId),
                        getTeamBoardTickets(teamId, sprintId),
                        // Only a warning: the board still works without it.
                        getRunningWarning(teamId, sprintId).catch(() => ""),
                    ]);
                if (cancelled) return;

                setMemberships(loadedMemberships);
                setCapacities(loadedCapacities);
                setRunningWarning(loadedWarning);
                setTickets(
                    apiTickets.map((ticket) =>
                        mapApiTicketToBoardTicket(
                            ticket,
                            allTeamsRef.current,
                            usersRef.current
                        )
                    )
                );
                setHasLoadedBoard(true);
            } catch (loadError) {
                if (cancelled) return;
                setLastLoadedBoard(null);
                setLoadError(
                    loadError instanceof Error
                        ? loadError.message
                        : "Failed to load the selected team board."
                );
            } finally {
                if (!cancelled) setIsLoading(false);
            }
        }

        void loadSelectedBoard();
        return () => {
            cancelled = true;
        };
    }, [
        isBaseDataLoaded,
        isDeveloper,
        selectedSprintId,
        teamLookupSprintId,
        teamsSprintId,
        selectedTeam?.id,
        refreshKey,
        isRefreshingBaseData,
    ]);

    const selectedSprint =
        sprints.find((sprint) => sprint.id === selectedSprintId) ?? null;
    const previousBoard = hasLoadedBoard ? null : lastLoadedBoard;
    const shownSprint = previousBoard ? previousBoard.sprint : selectedSprint;
    const shownTickets = previousBoard ? previousBoard.tickets : tickets;
    const shownWarning = previousBoard ? previousBoard.runningWarning : runningWarning;
    // The dropdown the user just changed shows the new choice right away.
    const isSwitchingSprint =
        previousBoard !== null && previousBoard.sprint?.id !== selectedSprintId;
    const shownTeams = isSwitchingSprint ? previousBoard.teams : apiTeams;
    const shownTeamId = isSwitchingSprint ? previousBoard.teamId : selectedTeamId;
    const selectedTicket = tickets.find((ticket) => ticket.id === selectedTicketId) ?? null;
    const unresolvedParentId =
        selectedTicket?.parent !== null &&
            selectedTicket?.parent !== undefined &&
            !tickets.some((ticket) => ticket.id === selectedTicket.parent)
            ? selectedTicket.parent
            : null;

    useEffect(() => {
        if (unresolvedParentId === null) {
            setResolvedParentTicket(null);
            setParentError("");
            return;
        }

        let cancelled = false;
        setResolvedParentTicket(null);
        setParentError("");

        void getTeamBoardTicket(unresolvedParentId)
            .then((parentTicket) => {
                if (!cancelled) setResolvedParentTicket(parentTicket);
            })
            .catch((parentLoadError: unknown) => {
                if (cancelled) return;
                setParentError(
                    parentLoadError instanceof Error
                        ? parentLoadError.message
                        : "Failed to load the parent ticket."
                );
            });

        return () => {
            cancelled = true;
        };
    }, [unresolvedParentId]);

    // A ticket moved on from a finished sprint is shown as it was there, so
    // it isn't refreshed from its current state.
    const selectedIsHistory = selectedTicket?.fromHistory ?? false;

    useEffect(() => {
        if (selectedTicketId === null || isEditingTicket || selectedIsHistory) return;
        let cancelled = false;

        getTeamBoardTicket(selectedTicketId)
            .then((fresh) => {
                if (cancelled) return;
                if (!applyFreshTicket(fresh)) setSelectedTicketId(null);
            })
            .catch(() => {});
        return () => {
            cancelled = true;
        };
    }, [selectedTicketId, isEditingTicket, selectedIsHistory, applyFreshTicket]);

    const ticketWithParentTitle = useMemo(
        () => {
            if (!selectedTicket) return null;
            const parentTicket = selectedTicket.parent === null
                ? null
                : tickets.find((ticket) => ticket.id === selectedTicket.parent) ??
                (resolvedParentTicket?.id === selectedTicket.parent
                    ? resolvedParentTicket
                    : null);
            return {
                ...selectedTicket,
                parentTitle: parentTicket?.title ?? null,
                parentType: parentTicket?.type ?? null,
            };
        },
        [selectedTicket, tickets, resolvedParentTicket]
    );
    const editTicketCandidates = useMemo(() => {
        if (
            !resolvedParentTicket ||
            tickets.some((ticket) => ticket.id === resolvedParentTicket.id)
        ) {
            return tickets;
        }
        return [
            ...tickets,
            mapApiTicketToBoardTicket(resolvedParentTicket, allTeams, users),
        ];
    }, [allTeams, resolvedParentTicket, tickets, users]);

    // After a status change the team can go over or back under its limit (SPR-9).
    const refreshRunningWarning = async (teamId: number, sprintId: number) => {
        try {
            const warning = await getRunningWarning(teamId, sprintId);
            if (
                selectedTeamIdRef.current === teamId &&
                selectedSprintIdRef.current === sprintId
            ) {
                setRunningWarning(warning);
            }
        } catch {
            // Only a warning: the status change itself is already saved.
        }
    };

    const updateTicketStatus = async (
        ticketId: number,
        status: BoardTicketStatus
    ) => {
        const originSprintId = selectedSprintIdRef.current;
        const originTeamId = selectedTeamIdRef.current;
        if (!canMoveTickets) return;
        const ticket = tickets.find((item) => item.id === ticketId);
        if (
            !ticket ||
            ticket.status === status ||
            updatingTicketIds.has(ticketId)
        ) {
            return;
        }

        setUpdatingTicketIds((current) => new Set(current).add(ticketId));
        setStatusError("");
        setTickets((current) =>
            current.map((item) =>
                item.id === ticketId ? { ...item, status } : item
            )
        );

        try {
            const updatedTicket = await updateTeamBoardTicketStatus(ticketId, status);
            if (
                selectedSprintIdRef.current !== originSprintId ||
                selectedTeamIdRef.current !== originTeamId
            ) {
                return;
            }
            const updatedBoardTicket = mapApiTicketToBoardTicket(
                updatedTicket,
                allTeams,
                users
            );
            setTickets((current) => {
                const ticketIndex = current.findIndex(
                    (item) => item.id === ticketId
                );
                if (ticketIndex < 0) return current;
                if (
                    originTeamId === null ||
                    updatedTicket.sprint !== originSprintId ||
                    !updatedTicket.teams.includes(originTeamId)
                ) {
                    return current.filter((item) => item.id !== ticketId);
                }

                const next = [...current];
                next[ticketIndex] = updatedBoardTicket;
                return next;
            });
            if (originTeamId !== null && originSprintId !== null) {
                void refreshRunningWarning(originTeamId, originSprintId);
            }
        } catch (updateError) {
            if (
                selectedSprintIdRef.current !== originSprintId ||
                selectedTeamIdRef.current !== originTeamId
            ) {
                return;
            }
            setTickets((current) =>
                current.map((item) =>
                    item.id === ticketId
                        ? { ...item, status: ticket.status }
                        : item
                )
            );
            setStatusError(
                updateError instanceof Error
                    ? updateError.message
                    : "Failed to update ticket status."
            );
        } finally {
            setUpdatingTicketIds((current) => {
                const next = new Set(current);
                next.delete(ticketId);
                return next;
            });
        }
    };

    const handleTicketDrop = (status: BoardTicketStatus) => {
        if (canMoveTickets && draggedTicketId !== null) {
            void updateTicketStatus(draggedTicketId, status);
            setDraggedTicketId(null);
        }
    };

    const clearBoardForSelectionChange = () => {
        setTickets([]);
        setMemberships([]);
        setCapacities([]);
        setRunningWarning("");
        setHasLoadedBoard(false);
        setIsLoading(true);
        setLoadError("");
        setStatusError("");
        setParentError("");
        setSelectedTicketId(null);
        setIsEditingTicket(false);
        setDraggedTicketId(null);
    };

    const handleSprintChange = (sprintId: number) => {
        if (sprintId === selectedSprintId) return;
        clearBoardForSelectionChange();
        selectedSprintIdRef.current = sprintId;
        setSelectedSprintId(sprintId);
        setTeamsSprintId(null);
        setTeamLookupSprintId(null);
        setUserSprintTeam(null);
    };

    const handleTeamChange = (teamId: number) => {
        if (teamId === selectedTeamId) return;
        clearBoardForSelectionChange();
        selectedTeamIdRef.current = teamId;
        setSelectedTeamId(teamId);
    };

    const handleTicketSave = async (
        ticketId: number,
        payload: UpdateTeamBoardTicketPayload
    ) => {
        if (!canMoveTickets) {
            throw new Error("You do not have permission to edit team board tickets.");
        }
        const updatedTicket = await updateTeamBoardTicket(ticketId, payload);
        const updatedBoardTicket = mapApiTicketToBoardTicket(
            updatedTicket,
            allTeams,
            users
        );
        setTickets((current) => {
            const ticketIndex = current.findIndex((ticket) => ticket.id === ticketId);
            if (ticketIndex < 0) return current;

            if (
                updatedTicket.sprint !== selectedSprintId ||
                !selectedTeam ||
                !updatedTicket.teams.includes(selectedTeam.id)
            ) {
                return current.filter((ticket) => ticket.id !== ticketId);
            }

            const nextTickets = [...current];
            nextTickets[ticketIndex] = updatedBoardTicket;
            return nextTickets;
        });
        setSelectedTicketId(null);
        setIsEditingTicket(false);
        refreshData();
    };

    const handleEditClick = async () => {
        if (selectedTicketId === null || isOpeningEdit) return;
        setIsOpeningEdit(true);
        try {
            const fresh = await trackAction(getTeamBoardTicket(selectedTicketId));
            if (!applyFreshTicket(fresh)) {
                setSelectedTicketId(null);
                setStatusError("This ticket was moved and is no longer on this board.");
                return;
            }
            setIsEditingTicket(true);
        } catch (editLoadError) {
            setStatusError(
                editLoadError instanceof Error
                    ? editLoadError.message
                    : "Failed to load the ticket."
            );
        } finally {
            setIsOpeningEdit(false);
        }
    };

    const donePointsByNow = tickets.reduce(
        (sum, ticket) =>
            sum + (ticket.status === "DONE"
                ? (ticket.estimatePoints ?? 0)
                : 0),
        0
    );
    const capacityPoints = selectedTeam?.availablePoints ?? 0;
    const displayedMetrics = hasLoadedBoard
        ? { plannedPoints, donePoints: donePointsByNow, capacityPoints }
        : lastLoadedBoard;

    useEffect(() => {
        if (!hasLoadedBoard || isLoading) return;
        setLastLoadedBoard({
            sprint: selectedSprint,
            teams: apiTeams,
            teamId: selectedTeamId,
            tickets,
            plannedPoints,
            donePoints: donePointsByNow,
            capacityPoints,
            runningWarning,
        });
    }, [
        capacityPoints,
        donePointsByNow,
        hasLoadedBoard,
        isLoading,
        plannedPoints,
        selectedSprint,
        apiTeams,
        selectedTeamId,
        tickets,
        runningWarning,
    ]);

    // Sprint report of a finished sprint: what was done and where the rest went.
    const completedCount = shownTickets.filter((ticket) => ticket.status === "DONE").length;
    const notCompletedCount = shownTickets.length - completedCount;
    const movedToBacklogCount = shownTickets.filter(
        (ticket) => ticket.fromHistory && ticket.movedToSprintId === null
    ).length;
    const movedToSprints = Array.from(
        shownTickets.reduce((counts, ticket) => {
            if (ticket.fromHistory && ticket.movedToSprintId !== null) {
                const name = sprintNames.get(ticket.movedToSprintId) ?? "the next sprint";
                counts.set(name, (counts.get(name) ?? 0) + 1);
            }
            return counts;
        }, new Map<string, number>())
    );
    const movedSummary = [
        ...movedToSprints.map(([name, count]) => `${count} to ${name}`),
        ...(movedToBacklogCount ? [`${movedToBacklogCount} to backlog`] : []),
    ].join(" · ");

    const truncate = (text: string, max = 22) =>
        text.length > max ? `${text.slice(0, max - 1)}…` : text;

    return (
        <main className={`${styles.page} ${isFirstLoad ? "page-loading" : ""} ${previousBoard ? styles.switching : ""}`}>
            <div className={styles.pageInner}>
                <header className={styles.pageHeader}>
                    <div className={styles.teamHeader}>
                        <h1>Team Board</h1>
                        {!hasLoadFailed && (
                        <div className={styles.selectors} >
                            {shownTeams.length > 0 ? (
                                <select
                                    value={shownTeamId ?? ""}
                                    onChange={(event) =>
                                        handleTeamChange(Number(event.target.value))
                                    }
                                    aria-label="Team"
                                    disabled={isLoading && !hasLoadedBoard}
                                    className={styles.teamSelector}
                                    title={selectedTeam?.name || ""}
                                >
                                    {shownTeams.map((team) => (
                                        <option key={team.id} value={team.id} title={team.name}>
                                            {truncate(team.name)}
                                        </option>
                                    ))}
                                </select>
                            ) : (
                                <div className={`${styles.selectorDisplay} ${styles.teamSelector}`}>
                                    <span className={styles.noElementFound}>
                                        {isBoardLoading ? "" : isDeveloper && !userSprintTeam ? "Not assigned" : "No teams found"}
                                    </span>
                                </div>
                            )}
                        </div>
                        )}
                    </div>
                    {!hasLoadFailed && (
                    <div className={styles.sprintHeader}>
                        <div className={styles.sprintHeaderLeft}>
                            <div className={styles.selectors}>
                                {sprints.length > 0 ? (
                                    <SprintSelect
                                        id="board-sprint"
                                        label="Sprint"
                                        sprints={sprintOptions}
                                        value={selectedSprintId}
                                        placeholder=""
                                        disabled={isLoading && !hasLoadedBoard}
                                        onChange={handleSprintChange}
                                    />
                                ) : (
                                    <div className={`${styles.selectorDisplay} ${styles.teamSelector}`}>
                                        <span className={styles.noElementFound}>{isBoardLoading ? "" : "No sprints found"}</span>
                                    </div>
                                )}
                            </div>
                            <div className={styles.sprintInfo}>
                                <span className={styles.sprintDates}>
                                    {shownSprint
                                        ? `${shownSprint.startDate} – ${shownSprint.endDate}`
                                        : isBaseDataLoaded ? "No dates available" : ""}
                                </span>
                                {/* <span className={styles.sprintDates}>
                                    {selectedSprint ? (
                                        <>
                                            <span>{selectedSprint.startDate}</span>
                                            <span>–</span>
                                            <span>{selectedSprint.endDate}</span>
                                        </>
                                    ) : (
                                        "No dates available"
                                    )}
                                </span> */}
                                {shownSprint && (
                                    <span className={`${styles.sprintStatus} ${shownSprint.state === "Active"
                                        ? styles.active
                                        : shownSprint.state === "Finished"
                                            ? styles.completed
                                            : styles.planning
                                        }`}>
                                        {shownSprint.state === "Active"
                                            ? "Active"
                                            : shownSprint.state === "Finished"
                                                ? "Finished"
                                                : shownSprint.state === "Planning"
                                                    ? "Planning"
                                                    : "Unknown"}
                                    </span>
                                )}
                            </div>
                        </div>
                        <div className={styles.capacity} aria-busy={isLoading}>
                            <div className={styles.capacityHeader}>
                                <span className={styles.capacityTitle}>Planned/Capacity</span>
                                <span className={styles.capacityValue}>
                                    <span>
                                        {displayedMetrics
                                            ? `${displayedMetrics.plannedPoints} / ${displayedMetrics.capacityPoints}`
                                            : "- / -"}
                                    </span>{" "}
                                    <span>pts</span>
                                </span>
                            </div>
                            <CapacityBar
                                first={displayedMetrics?.plannedPoints ?? 0}
                                second={displayedMetrics?.capacityPoints ?? 0}
                            />
                        </div>
                        <div className={styles.capacity} aria-busy={isLoading}>
                            <div className={styles.capacityHeader}>
                                <span className={styles.capacityTitle}>Done/Planned</span>
                                <span className={styles.capacityValue}>
                                    <span>
                                        {displayedMetrics
                                            ? `${displayedMetrics.donePoints} / ${displayedMetrics.plannedPoints}`
                                            : "- / -"}
                                    </span>{" "}
                                    <span>pts</span>
                                </span>
                            </div>
                            <CapacityBar
                                first={displayedMetrics?.donePoints ?? 0}
                                second={displayedMetrics?.plannedPoints ?? 0}
                            />
                        </div>
                    </div>
                    )}
                </header>

                {!hasLoadFailed && shownSprint?.state === "Finished" && displayedMetrics && (
                    <section className={styles.sprintReport} aria-label="Sprint report">
                        <div className={styles.reportItem}>
                            <span>Completed</span>
                            <strong>
                                {completedCount} of {shownTickets.length} {shownTickets.length === 1 ? "ticket" : "tickets"}
                            </strong>
                        </div>
                        <div className={styles.reportItem}>
                            <span>Not completed</span>
                            <strong className={notCompletedCount ? styles.reportWarning : undefined}>
                                {notCompletedCount} {notCompletedCount === 1 ? "ticket" : "tickets"}
                            </strong>
                            {movedSummary && <small>{movedSummary}</small>}
                        </div>
                        <span className={styles.readOnly}>
                            <LockIcon size={13} />
                            Read only
                        </span>
                    </section>
                )}
                {!hasLoadFailed && shownSprint?.state !== "Finished" && shownWarning && (
                    <p className={styles.runningWarning} role="status"><strong>Warning:</strong> {shownWarning}</p>
                )}
                {loadError ? (
                    <ServerError
                        message={loadError}
                        onRetry={() => {
                            setLoadError("");
                            refreshData();
                        }}
                    />
                ) : actionError && <ServerError message={actionError} />}
                {isBoardLoading && <LoadingSpinner page quick={!isFirstLoad} label="Loading team board..." />}
                {/* {!isLoading && !loadError && isDeveloper && selectedSprint && teamLookupSprintId === selectedSprintId && !selectedTeam && (
                    <p className={styles.message} role="status">
                        You are not assigned to a team in this sprint.
                    </p>
                )} */}
                {/* {!isLoading && !loadError && !isDeveloper && apiTeams.length === 0 && (
                    <p className={styles.message} role="status">No active teams are available.</p>
                )} */}
                {/* {!isLoading && !loadError && sprints.length === 0 && (
                    <p className={styles.message} role="status">No sprints are available.</p>
                )} */}

                {!hasLoadFailed && shownSprint && (
                    <ColumnGrid
                        ariaLabel={`${selectedTeam ? selectedTeam.name : 'No'} sprint board`}
                        ariaBusy={isLoading}
                    >
                        {boardColumns.map((column) => (
                            <BoardColumn
                                key={column.status}
                                status={column.status}
                                label={column.label}
                                isLoading={isBoardLoading && !previousBoard}
                                tickets={shownTickets.filter(
                                    (ticket) => ticket.status === column.status
                                )}
                                currentUserId={user?.id ?? null}
                                onTicketSelect={(ticket) =>
                                    setSelectedTicketId(ticket.id)
                                }
                                onTicketDragStart={setDraggedTicketId}
                                onTicketDrop={handleTicketDrop}
                                canMoveTickets={canMoveTickets}
                                sprintNames={sprintNames}
                            />
                        ))}
                    </ColumnGrid>
                )}

                <TicketDetails
                    ticket={isEditingTicket ? null : ticketWithParentTitle}
                    teams={allTeams}
                    sprint={selectedSprint}
                    canEdit={canMoveTickets}
                    onClose={() => {
                        setSelectedTicketId(null);
                        setIsEditingTicket(false);
                    }}
                    onEdit={() => handleEditClick()}
                />
                <EditTicket
                    ticket={canMoveTickets && isEditingTicket ? ticketWithParentTitle : null}
                    tickets={editTicketCandidates}
                    teams={allTeams}
                    availableTeams={apiTeams}
                    users={users}
                    memberships={memberships}
                    sprintId={selectedSprintId ?? -1}
                    onClose={() => setIsEditingTicket(false)}
                    onSave={handleTicketSave}
                    statusOptions={boardColumns}
                />
            </div>
        </main>
    );
}
