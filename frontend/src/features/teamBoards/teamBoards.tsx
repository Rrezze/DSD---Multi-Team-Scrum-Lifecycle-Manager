import { useMemo, useState } from "react";
import styles from "./teamBoards.module.css";
import BoardColumn, { boardColumns } from "./components/boardColumn/boardColumn";
import BoardSummary from "./components/boardSummary/boardSummary";
import TicketDetails from "./components/ticketDetails/ticketDetails";
import { boardSprints, boardTeams, boardTickets } from "./teamBoardsData";
import type { BoardTicket, BoardTicketStatus } from "./teamBoardsTypes";

export default function TeamBoards() {
    const [selectedTeamId, setSelectedTeamId] = useState(boardTeams[0].id);
    const [selectedSprintId, setSelectedSprintId] = useState(boardSprints[1].id);
    const [tickets, setTickets] = useState(boardTickets);
    const [draggedTicketId, setDraggedTicketId] = useState<number | null>(null);
    const [selectedTicketId, setSelectedTicketId] = useState<number | null>(null);

    const selectedTeam =
        boardTeams.find((team) => team.id === selectedTeamId) ?? boardTeams[0];
    const selectedSprint =
        boardSprints.find((sprint) => sprint.id === selectedSprintId) ??
        boardSprints[0];
    const teamTickets = useMemo(
        () =>
            tickets.filter((ticket) =>
                ticket.teamNames.includes(selectedTeam.name) &&
                ticket.sprintId === selectedSprintId
            ),
        [selectedSprintId, selectedTeam.name, tickets]
    );
    const selectedTicket =
        teamTickets.find((ticket) => ticket.id === selectedTicketId) ?? null;

    const updateTicketStatus = (
        ticketId: number,
        status: BoardTicketStatus
    ) => {
        setTickets((currentTickets) =>
            currentTickets.map((ticket) =>
                ticket.id === ticketId ? { ...ticket, status } : ticket
            )
        );
    };

    const handleTicketDrop = (status: BoardTicketStatus) => {
        if (draggedTicketId !== null) {
            updateTicketStatus(draggedTicketId, status);
            setDraggedTicketId(null);
        }
    };

    return (
        <main className={styles.page}>
            <header className={styles.header}>
                <div>
                    <h1>Team Board</h1>
                    <p>Track sprint work across your team.</p>
                </div>
                <div className={styles.selectors}>
                    <label>
                        Team
                        <select
                            value={selectedTeamId}
                            onChange={(event) => setSelectedTeamId(event.target.value)}
                            aria-label="Team"
                        >
                            {boardTeams.map((team) => (
                                <option key={team.id} value={team.id}>
                                    {team.name}
                                    {team.id === "platform" ? " (Your team)" : ""}
                                </option>
                            ))}
                        </select>
                    </label>
                    <label>
                        Sprint
                        <select
                            value={selectedSprintId}
                            onChange={(event) =>
                                setSelectedSprintId(Number(event.target.value))
                            }
                            aria-label="Sprint"
                        >
                            {boardSprints.map((sprint) => (
                                <option key={sprint.id} value={sprint.id}>
                                    {sprint.name}
                                </option>
                            ))}
                        </select>
                    </label>
                </div>
            </header>

            <BoardSummary
                team={selectedTeam}
                sprint={selectedSprint}
                tickets={teamTickets}
            />

            <p className={styles.previewNotice}>
                Preview board · Updates are local only and are not saved.
            </p>

            <div className={styles.board} aria-label={`${selectedTeam.name} sprint board`}>
                {boardColumns.map((column) => (
                    <BoardColumn
                        key={column.status}
                        status={column.status}
                        label={column.label}
                        tickets={teamTickets.filter(
                            (ticket) => ticket.status === column.status
                        )}
                        onTicketSelect={(ticket: BoardTicket) =>
                            setSelectedTicketId(ticket.id)
                        }
                        onTicketDragStart={setDraggedTicketId}
                        onTicketDrop={handleTicketDrop}
                    />
                ))}
            </div>

            <TicketDetails
                ticket={selectedTicket}
                onClose={() => setSelectedTicketId(null)}
                onStatusChange={updateTicketStatus}
            />
        </main>
    );
}
