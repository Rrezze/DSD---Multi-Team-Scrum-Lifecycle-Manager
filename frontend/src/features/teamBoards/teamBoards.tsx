import { useEffect, useMemo, useState } from "react";

import Notification from "../../components/notification/notification";
import { getMemberships, getTeamCapacities, getTeams } from "../teams/teamsApi";
import type { ApiMembership, ApiTeamCapacity } from "../teams/teamsApi";
import { getSprints } from "../sprintPlanning/sprintPlanningApi";
import { getUsers } from "../users/usersApi";
import type { ApiUser } from "../users/usersTypes";
import BoardColumn, { boardColumns } from "./components/boardColumn/boardColumn";
import BoardSummary from "./components/boardSummary/boardSummary";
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
    mapApiTeamToBoardTeam,
    mapApiTicketToBoardTicket,
} from "./teamBoardsData";
import type { BoardSprint, BoardTeam, BoardTicket, BoardTicketStatus } from "./teamBoardsTypes";
import type { ApiTeam } from "../teams/teamsTypes";
import styles from "./teamBoards.module.css";

export default function TeamBoards() {
    const [apiTeams, setApiTeams] = useState<ApiTeam[]>([]);
    const [sprints, setSprints] = useState<BoardSprint[]>([]);
    const [users, setUsers] = useState<ApiUser[]>([]);
    const [memberships, setMemberships] = useState<ApiMembership[]>([]);
    const [capacities, setCapacities] = useState<ApiTeamCapacity[]>([]);
    const [tickets, setTickets] = useState<BoardTicket[]>([]);
    const [selectedTeamId, setSelectedTeamId] = useState<number | null>(null);
    const [selectedSprintId, setSelectedSprintId] = useState<number | null>(null);
    const [selectedTicketId, setSelectedTicketId] = useState<number | null>(null);
    const [isEditingTicket, setIsEditingTicket] = useState(false);
    const [refreshKey, setRefreshKey] = useState(0);
    const [draggedTicketId, setDraggedTicketId] = useState<number | null>(null);
    const [isBaseDataLoaded, setIsBaseDataLoaded] = useState(false);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState("");
    const [statusError, setStatusError] = useState("");
    const [statusSuccess, setStatusSuccess] = useState("");
    const [updatingTicketIds, setUpdatingTicketIds] = useState<Set<number>>(
        () => new Set()
    );

    useEffect(() => {
        let cancelled = false;

        async function loadBoardOptions() {
            try {
                const [loadedTeams, apiSprints, loadedUsers] = await Promise.all([
                    getTeams(),
                    getSprints(),
                    getUsers(),
                ]);
                if (cancelled) return;

                setApiTeams(loadedTeams.filter((team) => team.is_active));
                setSprints(apiSprints.map((sprint) => mapApiSprintToBoardSprint(sprint)));
                setUsers(loadedUsers);
                setSelectedTeamId(loadedTeams.find((team) => team.is_active)?.id ?? null);
                setSelectedSprintId(apiSprints[0]?.id ?? null);
                setIsBaseDataLoaded(true);
                if (
                    !loadedTeams.some((team) => team.is_active) ||
                    apiSprints.length === 0
                ) {
                    setIsLoading(false);
                }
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

    useEffect(() => {
        if (!isBaseDataLoaded) return;
        if (selectedTeamId === null || selectedSprintId === null) {
            setIsLoading(false);
            return;
        }
        const teamId = selectedTeamId;
        const sprintId = selectedSprintId;

        let cancelled = false;

        async function loadSelectedBoard() {
            setIsLoading(true);
            setLoadError("");
            setStatusError("");
            setStatusSuccess("");
            setMemberships([]);
            setCapacities([]);
            setTickets([]);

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
        selectedSprintId,
        selectedTeamId,
        refreshKey,
        users,
    ]);

    const boardTeams: BoardTeam[] = useMemo(
        () => apiTeams.map((team) =>
            mapApiTeamToBoardTeam(team, capacities)
        ),
        [apiTeams, capacities]
    );
    const selectedTeam =
        boardTeams.find((team) => team.id === selectedTeamId) ?? null;
    const selectedSprint =
        sprints.find((sprint) => sprint.id === selectedSprintId) ?? null;
    const selectedTicket = tickets.find((ticket) => ticket.id === selectedTicketId) ?? null;
    const ticketWithParentTitle = selectedTicket
        ? {
            ...selectedTicket,
            parentTitle: selectedTicket.parent === null
                ? null
                : tickets.find((ticket) => ticket.id === selectedTicket.parent)?.title ?? null,
            parentType: selectedTicket.parent === null
                ? null
                : tickets.find((ticket) => ticket.id === selectedTicket.parent)?.type ?? null,
        }
        : null;

    const updateTicketStatus = async (
        ticketId: number,
        status: BoardTicketStatus
    ) => {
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
        setStatusSuccess("");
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
            const statusLabel = boardColumns.find(
                (column) => column.status === updatedTicket.status
            )?.label ?? updatedTicket.status;
            setStatusSuccess(`Ticket #${ticketId} moved to ${statusLabel}.`);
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
            setStatusSuccess("");
        } finally {
            setUpdatingTicketIds((current) => {
                const next = new Set(current);
                next.delete(ticketId);
                return next;
            });
        }
    };

    const handleTicketDrop = (status: BoardTicketStatus) => {
        if (draggedTicketId !== null) {
            void updateTicketStatus(draggedTicketId, status);
            setDraggedTicketId(null);
        }
    };

    const handleTeamChange = (teamId: number) => {
        setSelectedTeamId(teamId);
        setSelectedTicketId(null);
        setIsEditingTicket(false);
    };

    const handleSprintChange = (sprintId: number) => {
        setSelectedSprintId(sprintId);
        setSelectedTicketId(null);
        setIsEditingTicket(false);
    };

    const handleTicketSave = async (
        ticketId: number,
        payload: UpdateTeamBoardTicketPayload
    ) => {
        await updateTeamBoardTicket(ticketId, payload);
        setSelectedTicketId(null);
        setIsEditingTicket(false);
        setRefreshKey((current) => current + 1);
    };

    return (
        <main className={styles.page}>
            <header className={styles.header}>
                <div>
                    <h1>Team Board</h1>
                </div>
                <div className={styles.selectors}>
                    {apiTeams.length > 0 && (
                        <select
                            value={selectedTeamId ?? ""}
                            onChange={(event) =>
                                handleTeamChange(Number(event.target.value))
                            }
                            aria-label="Team"
                            disabled={isLoading}
                        >
                            {apiTeams.map((team) => (
                                <option key={team.id} value={team.id}>
                                    {team.name.toUpperCase()}
                                </option>
                            ))}
                        </select>
                    )}
                    {sprints.length > 0 && (
                        <select
                            value={selectedSprintId ?? ""}
                            onChange={(event) =>
                                handleSprintChange(Number(event.target.value))
                            }
                            aria-label="Sprint"
                            disabled={isLoading}
                        >
                            {sprints.map((sprint) => (
                                <option key={sprint.id} value={sprint.id}>
                                    {sprint.name.toUpperCase()}
                                </option>
                            ))}
                        </select>
                    )}
                </div>
            </header>

            {loadError && <p className={styles.error} role="alert">{loadError}</p>}
            {updatingTicketIds.size > 0 && (
                <p className={styles.message} role="status">
                    Updating ticket status...
                </p>
            )}
            {statusSuccess && <Notification type="success" message={statusSuccess} />}
            {statusError && <Notification type="error" message={statusError} />}
            {isLoading && <p className={styles.message} role="status">Loading team board...</p>}
            {!isLoading && !loadError && apiTeams.length === 0 && (
                <p className={styles.message} role="status">No active teams are available.</p>
            )}
            {!isLoading && !loadError && apiTeams.length > 0 && sprints.length === 0 && (
                <p className={styles.message} role="status">No sprints are available.</p>
            )}

            {!isLoading && !loadError && selectedTeam && selectedSprint && (
                <>
                    <BoardSummary
                        team={selectedTeam}
                        sprint={selectedSprint}
                        tickets={tickets}
                    />
                    <div className={styles.board} aria-label={`${selectedTeam.name} sprint board`}>
                        {boardColumns.map((column) => (
                            <BoardColumn
                                key={column.status}
                                status={column.status}
                                label={column.label}
                                tickets={tickets.filter(
                                    (ticket) => ticket.status === column.status
                                )}
                                onTicketSelect={(ticket) =>
                                    setSelectedTicketId(ticket.id)
                                }
                                onTicketDragStart={setDraggedTicketId}
                                onTicketDrop={handleTicketDrop}
                            />
                        ))}
                    </div>
                </>
            )}

            <TicketDetails
                ticket={isEditingTicket ? null : ticketWithParentTitle}
                onClose={() => {
                    setSelectedTicketId(null);
                    setIsEditingTicket(false);
                }}
                onEdit={() => setIsEditingTicket(true)}
            />
            <EditTicket
                ticket={isEditingTicket ? ticketWithParentTitle : null}
                tickets={tickets}
                teams={apiTeams}
                users={users}
                memberships={memberships}
                sprintId={selectedSprintId ?? -1}
                onClose={() => setIsEditingTicket(false)}
                onSave={handleTicketSave}
            />
        </main>
    );
}
