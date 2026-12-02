import Button from "../../../../components/button/Button";
import Modal from "../../../../components/modal/Modal";
import type { BoardTicket } from "../../teamBoardsTypes";
import styles from "./ticketDetails.module.css";

interface TicketDetailsProps {
    ticket: BoardTicket | null;
    canEdit: boolean;
    onClose: () => void;
    onEdit: () => void;
}

function displayStatus(status: BoardTicket["status"]): string {
    return status.replaceAll("_", " ");
}

function getInitials(name: string): string {
    return name
        .split(/\s+/)
        .map((part) => part[0] ?? "")
        .join("")
        .slice(0, 2)
        .toUpperCase();
}

export default function TicketDetails({
    ticket,
    canEdit,
    onClose,
    onEdit,
}: TicketDetailsProps) {
    return (
        <Modal
            isOpen={ticket !== null}
            onClose={onClose}
            labelledBy="team-board-ticket-title"
        >
            {ticket && (
                <div className={styles.container}>
                    <div className={styles.header}>
                        <div className={styles.heading}>
                            <p className={styles.eyebrow}>VIEW TICKET</p>
                            <h2
                                id="team-board-ticket-title"
                                className={styles.title}
                            >
                                Ticket #{ticket.id} · {ticket.title}
                            </h2>
                        </div>
                        {canEdit && (
                            <Button type="button" onClick={onEdit}>
                                Edit Ticket
                            </Button>
                        )}
                    </div>
                    <div className={styles.details}>
                        <div className={styles.field}>
                            <label>Title</label>
                            <p className={styles.fieldValue}>{ticket.title}</p>
                        </div>

                        <div className={styles.field}>
                            <label>Ticket type</label>
                            <p className={styles.fieldValue}>{ticket.type}</p>
                        </div>

                        <div className={`${styles.field} ${styles.descriptionField}`}>
                            <label>Description</label>
                            <p className={`${styles.descriptionValue} ${!ticket.description ? styles.placeholder : ""}`}>
                                {ticket.description || "No description provided."}
                            </p>
                        </div>

                        <div className={styles.field}>
                            <label>Estimate</label>
                            <p className={styles.fieldValue}>
                                {ticket.estimatePoints === null
                                    ? "Not estimated"
                                    : `${ticket.estimatePoints} PTS`}
                            </p>
                        </div>

                        <div className={styles.field}>
                            <label>Status</label>
                            <p className={`${styles.fieldValue} ${styles.statusValue}`}>
                                {displayStatus(ticket.status)}
                                <span aria-label="Status is read only">🔒</span>
                            </p>
                        </div>

                        <div className={styles.field}>
                            <label>Parent</label>
                            <p className={styles.fieldValue}>
                                {ticket.parent === null
                                    ? "No parent"
                                    : `${ticket.parentType ??
                                        (ticket.type === "STORY" ? "EPIC" : "TICKET")} #${ticket.parent}${
                                        ticket.parentTitle ? ` · ${ticket.parentTitle}` : ""
                                    }`}
                            </p>
                        </div>

                        <div className={styles.field}>
                            <label>Assignees</label>
                            <div className={styles.assigneeList}>
                                {ticket.assigneeNames.length > 0 ? (
                                    ticket.assigneeNames.map((name, index) => (
                                        <span
                                            key={`${name}-${index}`}
                                            className={styles.assigneeBadge}
                                        >
                                            <span className={styles.avatar} aria-hidden="true">
                                                {getInitials(name)}
                                            </span>
                                            {name}
                                        </span>
                                    ))
                                ) : (
                                    <p className={styles.fieldValue}>Unassigned</p>
                                )}
                            </div>
                        </div>

                        <div className={`${styles.field} ${styles.teams}`}>
                            <label>Teams</label>
                            <div className={styles.teamList}>
                                {ticket.teamNames.length > 0 ? (
                                    ticket.teamNames.map((team) => (
                                        <span key={team} className={styles.teamBadge}>
                                            {team}
                                        </span>
                                    ))
                                ) : (
                                    <p className={styles.fieldValue}>No teams assigned</p>
                                )}
                            </div>
                        </div>
                    </div>
                    <div className={styles.footerDivider} />
                </div>
            )}
        </Modal>
    );
}
