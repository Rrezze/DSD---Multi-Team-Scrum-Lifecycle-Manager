import type { DragEvent } from "react";
import type { BoardTicket, BoardTicketStatus } from "../../teamBoardsTypes";
import BoardTicketCard from "../boardTicket/boardTicket";
import styles from "./boardColumn.module.css";

export const boardColumns: {
    status: BoardTicketStatus;
    label: string;
}[] = [
    { status: "TODO", label: "To Do" },
    { status: "IN_PROGRESS", label: "In Progress" },
    { status: "WAITING_FOR_QA", label: "Waiting for QA" },
    { status: "IN_QA", label: "In QA" },
    { status: "DONE", label: "Done" },
];

interface BoardColumnProps {
    status: BoardTicketStatus;
    label: string;
    tickets: BoardTicket[];
    currentUserId: number | null;
    onTicketSelect: (ticket: BoardTicket) => void;
    onTicketDragStart: (ticketId: number) => void;
    onTicketDrop: (status: BoardTicketStatus) => void;
    canMoveTickets: boolean;
}

export default function BoardColumn({
    status,
    label,
    tickets,
    currentUserId,
    onTicketSelect,
    onTicketDragStart,
    onTicketDrop,
    canMoveTickets,
}: BoardColumnProps) {
    const handleDragOver = (event: DragEvent<HTMLElement>) => {
        if (!canMoveTickets) return;
        event.preventDefault();
    };

    return (
        <section
            className={styles.column}
            aria-label={label}
            onDragOver={canMoveTickets ? handleDragOver : undefined}
            onDrop={canMoveTickets ? (event) => {
                event.preventDefault();
                onTicketDrop(status);
            } : undefined}
        >
            <header className={styles.columnHeader}>
                <h2>{label}</h2>
                <span className={styles.count} aria-label={`${tickets.length} tickets`}>
                    {tickets.length}
                </span>
            </header>
            <div className={styles.ticketList}>
                {tickets.map((ticket) => (
                    <BoardTicketCard
                        key={ticket.id}
                        ticket={ticket}
                        currentUserId={currentUserId}
                        onSelect={onTicketSelect}
                        onDragStart={onTicketDragStart}
                        canMove={canMoveTickets}
                    />
                ))}
                {tickets.length === 0 && (
                    <div className={styles.emptyState}>No tickets here</div>
                )}
            </div>
        </section>
    );
}
