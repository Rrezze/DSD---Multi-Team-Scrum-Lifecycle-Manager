import { useEffect, useMemo, useState } from "react";

import { getMemberships, getTeamCapacities, getTeams, getUserSprintTeams } from "../teams/teamsApi";
import type { ApiMembership, ApiTeamCapacity, ApiTeamShort } from "../teams/teamsApi";
import { getSprints } from "../sprintPlanning/sprintPlanningApi";
import { getUsers } from "../users/usersApi";
import type { ApiUser } from "../users/usersTypes";
import ColumnGrid from "../../components/column/columnGrid";
import BoardColumn, { boardColumns } from "./components/boardColumn/boardColumn";
import TicketDetails from "./components/ticketDetails/ticketDetails";
import EditTicket from "./components/editTicket/editTicket";
import {
    getTeamBoardTickets,
    updateTeamBoardTicket,
    updateTeamBoardTicketStatus,
} from "./teamBoardsApi";
import type { UpdateTeamBoardTicketPayload } from "./teamBoardsApi";
import {
    mapApiSprintToBoardSprint,
    mapApiTicketToBoardTicket,
} from "./teamBoardsData";
import type { BoardSprint, BoardTeam, BoardTicket, BoardTicketStatus } from "./teamBoardsTypes";
import type { ApiTeam } from "../teams/teamsTypes";
import { useAuth } from "../authentication/authContext";
import styles from "./teamBoards.module.css";
import CapacityBar from "./components/capacityBar/capacityBar";
import useDelayedFlag from "../../hooks/useDelayedFlag";

export default function TeamBoards() {
    const { user, permissions } = useAuth();
    const canMoveTickets = permissions.canMoveTeamBoardTickets;
    const [apiTeams, setApiTeams] = useState<ApiTeam[]>([]);
    const [sprints, setSprints] = useState<BoardSprint[]>([]);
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
    const [isLoading, setIsLoading] = useState(true);
    const [hasLoadedBoard, setHasLoadedBoard] = useState(false);
    const showBoardLoading = useDelayedFlag(isLoading && !hasLoadedBoard);
    const [loadError, setLoadError] = useState("");
    const [statusError, setStatusError] = useState("");
    const error = loadError || statusError;
    const [updatingTicketIds, setUpdatingTicketIds] = useState<Set<number>>(
        () => new Set()
    );
    const [teamLookupSprintId, setTeamLookupSprintId] = useState<number | null>(null);
    // The sprint whose teams are in apiTeams (teams are per sprint, TEAM-5a).
    const [teamsSprintId, setTeamsSprintId] = useState<number | null>(null);
    const isDeveloper = user?.role === "DEVELOPER";
    const plannedPoints = useMemo(
        () => tickets.reduce((sum, ticket) => sum + (ticket.estimatePoints ?? 0), 0),
        [tickets]
    );

    useEffect(() => {
        let cancelled = false;

        async function loadBoardOptions() {
            try {
                const [apiSprints, loadedUsers] = await Promise.all([
                    getSprints(),
                    getUsers(),
                ]);
                if (cancelled) return;

                setSprints(apiSprints.map((sprint) => mapApiSprintToBoardSprint(sprint)));
                setUsers(loadedUsers);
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

                setSelectedSprintId(initialSprint?.id ?? null);
                setIsBaseDataLoaded(true);
                if (apiSprints.length === 0) setIsLoading(false);
            } catch (loadError) {
                if (cancelled) return;
                setLoadError(
                    loadError instanceof Error
                        ? loadError.message
                        : "Failed to load team board data."
                );
                setIsBaseDataLoaded(true);
                setIsLoading(false);
            }
        }

        void loadBoardOptions();
        return () => {
            cancelled = true;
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
                // Keep the chosen team if it's in this sprint too.
                setSelectedTeamId((currentId) =>
                    sprintTeams.some((team) => team.id === currentId)
                        ? currentId
                        : sprintTeams[0]?.id ?? null
                );
                setTeamsSprintId(sprintId);
            } catch (loadError) {
                if (cancelled) return;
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
    }, [isBaseDataLoaded, selectedSprintId]);

    useEffect(() => {
        if (!isBaseDataLoaded || selectedSprintId === null || !isDeveloper) return;
        const sprintId = selectedSprintId;
        let cancelled = false;

        async function loadUserTeam() {
            setIsLoading(true);
            setLoadError("");
            setStatusError("");
            setTeamLookupSprintId(null);

            try {
                if (!user) {
                    setTeamLookupSprintId(sprintId);
                    setIsLoading(false);
                    return;
                }

                const teams = await getUserSprintTeams(user.id, sprintId);

                if (cancelled) return;

                const team = teams[0] ?? null;
                setUserSprintTeam(team);
                setTeamLookupSprintId(sprintId);
                if (!team) setIsLoading(false);
            } catch (loadError) {
                if (cancelled) return;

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
    }, [isBaseDataLoaded, isDeveloper, selectedSprintId, user?.id]);

    const selectedTeam: BoardTeam | null = useMemo(() => {
        let team: ApiTeamShort | ApiTeam | null = null;
        if (isDeveloper) {
            team = userSprintTeam;
        } else {
            team = apiTeams.find((item) => item.id === selectedTeamId) ?? null;
        }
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
        isDeveloper,
        selectedTeamId,
        userSprintTeam,
    ]);

    useEffect(() => {
        if (
            !isBaseDataLoaded ||
            selectedSprintId === null ||
            teamsSprintId !== selectedSprintId ||
            (isDeveloper && teamLookupSprintId !== selectedSprintId)
        ) {
            return;
        }
        if (selectedTeam === null) {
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
                const [loadedMemberships, loadedCapacities, apiTickets] =
                    await Promise.all([
                        getMemberships(undefined, sprintId),
                        getTeamCapacities(sprintId),
                        getTeamBoardTickets(teamId, sprintId),
                    ]);
                if (cancelled) return;

                setMemberships(loadedMemberships);
                setCapacities(loadedCapacities);
                setTickets(
                    apiTickets.map((ticket) =>
                        mapApiTicketToBoardTicket(
                            ticket,
                            apiTeams,
                            users
                        )
                    )
                );
                setHasLoadedBoard(true);
            } catch (loadError) {
                if (cancelled) return;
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
        apiTeams,
        isBaseDataLoaded,
        isDeveloper,
        selectedSprintId,
        teamLookupSprintId,
        teamsSprintId,
        selectedTeam?.id,
        refreshKey,
        users,
    ]);

    const selectedSprint =
        sprints.find((sprint) => sprint.id === selectedSprintId) ?? null;
    const selectedTicket = tickets.find((ticket) => ticket.id === selectedTicketId) ?? null;
    const ticketWithParentTitle = useMemo(
        () =>
            selectedTicket
                ? {
                    ...selectedTicket,
                    parentTitle: selectedTicket.parent === null
                        ? null
                        : tickets.find((ticket) => ticket.id === selectedTicket.parent)?.title ?? null,
                    parentType: selectedTicket.parent === null
                        ? null
                        : tickets.find((ticket) => ticket.id === selectedTicket.parent)?.type ?? null,
                }
                : null,
        [selectedTicket, tickets]
    );

    const updateTicketStatus = async (
        ticketId: number,
        status: BoardTicketStatus
    ) => {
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
            setTickets((current) =>
                current.map((item) =>
                    item.id === ticketId
                        ? { ...item, status: updatedTicket.status }
                        : item
                )
            );
        } catch (updateError) {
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

    const handleSprintChange = (sprintId: number) => {
        setSelectedSprintId(sprintId);
        setSelectedTicketId(null);
        setIsEditingTicket(false);
    };

    const handleTeamChange = (teamId: number) => {
        setSelectedTeamId(teamId);
        setSelectedTicketId(null);
        setIsEditingTicket(false);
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
            apiTeams,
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
        setRefreshKey((current) => current + 1);
    };

    const donePointsByNow = tickets.reduce(
        (sum, ticket) =>
            sum + (ticket.status === "DONE"
                ? (ticket.estimatePoints ?? 0)
                : 0),
        0
    );

    const truncate = (text: string, max = 22) =>
        text.length > max ? `${text.slice(0, max - 1)}…` : text;

    return (
        <main className={styles.page}>
            <div className={styles.pageInner}>
                <header className={styles.pageHeader}>
                    <div className={styles.teamHeader}>
                        <h1>Team Board</h1>
                        <div className={styles.selectors} >
                            {isDeveloper ? (
                                <div className={`${styles.selectorDisplay} ${styles.teamSelector}`}>
                                    {selectedTeam ?
                                        (selectedTeam.name) :
                                        (<span className={styles.noElementFound}>Not assigned</span>)
                                    }
                                </div>
                            ) : (apiTeams.length > 0 ? (
                                <select
                                    value={selectedTeamId ?? ""}
                                    onChange={(event) =>
                                        handleTeamChange(Number(event.target.value))
                                    }
                                    aria-label="Team"
                                    disabled={isLoading && !hasLoadedBoard}
                                    className={styles.teamSelector}
                                >
                                    {apiTeams.map((team) => (
                                        <option key={team.id} value={team.id}>
                                            {team.name}
                                        </option>
                                    ))}
                                </select>
                            ):(
                                <div className={`${styles.selectorDisplay} ${styles.teamSelector}`}>
                                    <span className={styles.noElementFound}>No teams found</span>
                                </div>
                            ))
                            }
                        </div>
                    </div>
                    <div className={styles.sprintHeader}>
                        <div className={styles.sprintHeaderLeft}>
                            <div className={styles.selectors}>
                                {sprints.length > 0 ? (
                                    <select
                                        value={selectedSprintId ?? ""}
                                        onChange={(event) =>
                                            handleSprintChange(Number(event.target.value))
                                        }
                                        aria-label="Sprint"
                                        disabled={isLoading && !hasLoadedBoard}
                                    >
                                        {sprints.map((sprint) => (
                                            <option key={sprint.id} value={sprint.id} title={sprint.name}>
                                                {truncate(sprint.name)}
                                            </option>
                                        ))}
                                    </select>
                                ) : (
                                    <div className={`${styles.selectorDisplay} ${styles.teamSelector}`}>
                                        <span className={styles.noElementFound}>No sprints found</span>
                                    </div>
                            )}
                            </div>
                            <div className={styles.sprintInfo}>
                                <span className={styles.sprintDates}>
                                    {selectedSprint
                                        ? `${selectedSprint.startDate} – ${selectedSprint.endDate}`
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
                                {selectedSprint && (
                                    <span className={`${styles.sprintStatus} ${
                                        selectedSprint.state === "Active"
                                            ? styles.active
                                            : selectedSprint.state === "Finished"
                                                ? styles.completed
                                                : styles.planning
                                    }`}>
                                        {selectedSprint.state === "Active"
                                            ? "Active"
                                            : selectedSprint.state === "Finished"
                                                ? "Finished"
                                                : selectedSprint.state === "Planning"
                                                    ? "Planning"
                                                    : "Unknown"}
                                    </span>
                                )}
                            </div>
                        </div>
                        <div className={styles.capacity}>
                            <div className={styles.capacityHeader}>
                                <span className={styles.capacityTitle}>Planned/Available</span>
                                <span className={styles.capacityValue}>
                                    {hasLoadedBoard
                                        ? `${plannedPoints} / ${selectedTeam?.availablePoints || 0}`
                                        : "–"}
                                </span>
                            </div>
                            <CapacityBar
                                first={plannedPoints}
                                second={selectedTeam?.availablePoints || 0}
                            />
                        </div>
                        <div className={styles.capacity}>
                            <div className={styles.capacityHeader}>
                                <span className={styles.capacityTitle}>Done</span>
                                <span className={styles.capacityValue}>
                                    {hasLoadedBoard
                                        ? `${donePointsByNow} / ${selectedTeam?.availablePoints ?? 0}`
                                        : "–"}
                                </span>
                            </div>
                            <CapacityBar
                                first={donePointsByNow}
                                second={selectedTeam?.availablePoints ?? 0}
                            />
                        </div>
                    </div>
                </header>

                {error && <p className={styles.error} role="alert">{error}</p>}
                {showBoardLoading && (
                    <p className={styles.message} role="status">Loading team board...</p>
                )}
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

                {selectedSprint && (hasLoadedBoard || (!isLoading && !loadError)) && (
                    <ColumnGrid
                        ariaLabel={`${selectedTeam ? selectedTeam.name : 'No'} sprint board`}
                        ariaBusy={isLoading}
                    >
                        {boardColumns.map((column) => (
                            <BoardColumn
                                key={column.status}
                                status={column.status}
                                label={column.label}
                                tickets={tickets.filter(
                                    (ticket) => ticket.status === column.status
                                )}
                                currentUserId={user?.id ?? null}
                                onTicketSelect={(ticket) =>
                                    setSelectedTicketId(ticket.id)
                                }
                                onTicketDragStart={setDraggedTicketId}
                                onTicketDrop={handleTicketDrop}
                                canMoveTickets={canMoveTickets}
                            />
                        ))}
                    </ColumnGrid>
                )}

                <TicketDetails
                    ticket={isEditingTicket ? null : ticketWithParentTitle}
                    teams={apiTeams}
                    canEdit={canMoveTickets}
                    onClose={() => {
                        setSelectedTicketId(null);
                        setIsEditingTicket(false);
                    }}
                    onEdit={() => setIsEditingTicket(true)}
                />
                <EditTicket
                    ticket={canMoveTickets && isEditingTicket ? ticketWithParentTitle : null}
                    tickets={tickets}
                    teams={apiTeams}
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
