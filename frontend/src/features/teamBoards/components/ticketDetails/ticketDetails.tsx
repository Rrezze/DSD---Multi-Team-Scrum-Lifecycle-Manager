import Modal from "../../../../components/modal/Modal";
import type { BoardTicket, BoardTicketStatus } from "../../teamBoardsTypes";
import { boardColumns } from "../boardColumn/boardColumn";
import styles from "./ticketDetails.module.css";

interface TicketDetailsProps {
    ticket: BoardTicket | null;
    onClose: () => void;
    onStatusChange: (ticketId: number, status: BoardTicketStatus) => void;
}

export default function TicketDetails({
    ticket,
    onClose,
    onStatusChange,
}: TicketDetailsProps) {
    return (
        <Modal isOpen={ticket !== null} onClose={onClose}>
            {ticket && (
                <div className={styles.details}>
                    <p className={styles.ticketNumber}>Ticket #{ticket.id}</p>
                    <h2>{ticket.title}</h2>
                    <dl className={styles.fields}>
                        <div>
                            <dt>Type</dt>
                            <dd>{ticket.type}</dd>
                        </div>
                        <div>
                            <dt>Assignee</dt>
                            <dd>{ticket.assignee}</dd>
                        </div>
                        <div>
                            <dt>Estimate</dt>
                            <dd>{ticket.estimatePoints} points</dd>
                        </div>
                        <div>
                            <dt>Teams</dt>
                            <dd>{ticket.teamNames.join(", ")}</dd>
                        </div>
                    </dl>
                    <label className={styles.statusField}>
                        Status
                        <select
                            value={ticket.status}
                            onChange={(event) => {
                                const status = boardColumns.find(
                                    (column) =>
                                        column.status === event.target.value
                                )?.status;
                                if (status) {
                                    onStatusChange(ticket.id, status);
                                }
                            }}
                        >
                            {boardColumns.map((column) => (
                                <option key={column.status} value={column.status}>
                                    {column.label}
                                </option>
                            ))}
                        </select>
                    </label>
                    <p className={styles.localNotice}>
                        Status changes are shown locally and are not saved to a server.
                    </p>
                </div>
            )}
        </Modal>
    );
}
