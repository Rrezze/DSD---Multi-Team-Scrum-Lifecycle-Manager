
import Modal from "../modal/Modal";
import Button from "../button/Button";
import type { BacklogTicket } from "../../features/productBacklog/productBacklogTypes";
import type { ApiTeam } from "../../features/teams/teamsTypes";

import styles from "./viewTicket.module.css";
import { formatLabel } from "../../utils/stringUtils";

interface TicketDetailsProps {
    ticket: BacklogTicket | null;
    teams: ApiTeam[];
    canEdit?: boolean;
    onClose: () => void;
    onEdit: (ticket: BacklogTicket) => void;
}

export default function TicketDetails({
    ticket,
    teams,
    canEdit = false,
    onClose,
    onEdit
}: TicketDetailsProps) {
    return (
        <Modal
            isOpen={ticket !== null}
            onClose={onClose}
            labelledBy="ticket-details-title"
        >
            {ticket && (
                <div className={styles.container}>
                    <div className={styles.header}>
                        <div className="form-title">
                            <h2 id="ticket-details-title">
                                View Ticket #{ticket.id}
                            </h2>
                            <p className="form-description">
                                View the chosen ticket's details
                            </p>
                        </div>
                        {canEdit && (
                            <Button type="button" onClick={() => onEdit(ticket)}>
                                Edit Ticket
                            </Button>
                        )}
                    </div>
                    <div className={styles.details}>
                        <div className={styles.field}>
                            <label>Title</label>
                            <p className={styles.fieldValue}>
                                {ticket.title}
                            </p>
                        </div>

                        <div className={styles.field}>
                            <label>Ticket type</label>
                            <p className={styles.fieldValue}>
                                {formatLabel(ticket.type)}
                            </p>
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
                                {ticket.estimate_points !== null
                                    ? `${ticket.estimate_points} pts`
                                    : "-"}
                            </p>
                        </div>

                        <div className={styles.field}>
                            <label>Status</label>
                            <p className={`${styles.fieldValue} ${styles.statusValue}`}>
                                {formatLabel(ticket.status.replace(/_/g, " "))}
                            </p>
                        </div>

                        <div className={`${styles.field} ${styles.teams}`}>
                            <label>Teams</label>

                            <div className={styles.teamList}>
                                {ticket.teams.length > 0 ? (
                                    ticket.teams.map((teamId) => (
                                        <span key={teamId} className={styles.teamBadge}>
                                            {teams.find((team) => team.id === teamId)?.name
                                                ?? "Team name unavailable"}
                                        </span>
                                    ))
                                ) : (
                                    <p className={styles.fieldValue}>No teams assigned</p>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </Modal>
    );
}
