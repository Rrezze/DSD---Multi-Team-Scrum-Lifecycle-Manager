import type { DragEvent } from "react";
import Column from "../../../../components/column/column";
import type { BoardTicket, BoardTicketStatus } from "../../teamBoardsTypes";
import BoardTicketCard from "../boardTicket/boardTicket";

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
    isLoading: boolean;
    tickets: BoardTicket[];
    currentUserId: number | null;
    onTicketSelect: (ticket: BoardTicket) => void;
    onTicketDragStart: (ticketId: number) => void;
    onTicketDrop: (status: BoardTicketStatus) => void;
    canMoveTickets: boolean;
    sprintNames?: Map<number, string>;
}

export default function BoardColumn({
    status,
    label,
    isLoading,
    tickets,
    currentUserId,
    onTicketSelect,
    onTicketDragStart,
    onTicketDrop,
    canMoveTickets,
    sprintNames,
}: BoardColumnProps) {
    const handleDragOver = (event: DragEvent<HTMLElement>) => {
        if (!canMoveTickets) return;
        event.preventDefault();
    };

    return (
        <Column
            title={label}
            count={tickets.length}
            countLabel="tickets"
            emptyMessage={!isLoading && tickets.length === 0 ? "No tickets here" : undefined}
            onDragOver={canMoveTickets ? handleDragOver : undefined}
            onDrop={canMoveTickets ? (event) => {
                event.preventDefault();
                onTicketDrop(status);
            } : undefined}
        >
            {tickets.map((ticket) => (
                <BoardTicketCard
                    key={ticket.id}
                    ticket={ticket}
                    currentUserId={currentUserId}
                    onSelect={onTicketSelect}
                    onDragStart={onTicketDragStart}
                    canMove={canMoveTickets && !ticket.fromHistory}
                    movedToLabel={ticket.fromHistory
                        ? ticket.movedToSprintId === null
                            ? "Moved to backlog"
                            : `Moved to ${sprintNames?.get(ticket.movedToSprintId) ?? "the next sprint"}`
                        : null}
                />
            ))}
        </Column>
    );
}
