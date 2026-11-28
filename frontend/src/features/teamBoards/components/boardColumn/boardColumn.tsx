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
    onTicketSelect: (ticket: BoardTicket) => void;
    onTicketDragStart: (ticketId: number) => void;
    onTicketDrop: (status: BoardTicketStatus) => void;
}

export default function BoardColumn({
    status,
    label,
    tickets,
    onTicketSelect,
    onTicketDragStart,
    onTicketDrop,
}: BoardColumnProps) {
    const handleDragOver = (event: DragEvent<HTMLElement>) => {
        event.preventDefault();
    };

    return (
        <section
            className={styles.column}
            aria-label={label}
            onDragOver={handleDragOver}
            onDrop={(event) => {
                event.preventDefault();
                onTicketDrop(status);
            }}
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
                        onSelect={onTicketSelect}
                        onDragStart={onTicketDragStart}
                    />
                ))}
                {status === "DONE" && tickets.length === 0 && (
                    <div className={styles.dropHint}>
                        <span className={styles.dropArrow} aria-hidden="true">
                            ↓
                        </span>
                        <span>Drop a card here when it is done</span>
                    </div>
                )}
            </div>
        </section>
    );
}
