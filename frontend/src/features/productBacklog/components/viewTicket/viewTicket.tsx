
import Modal from "../../../../components/modal/Modal";
import Button from "../../../../components/button/Button";
import type { BacklogTicket } from "../../productBacklogTypes";
import type { ApiTeam } from "../../../teams/teamsTypes";

import styles from "./viewTicket.module.css";

interface TicketDetailsProps {
    ticket: BacklogTicket | null;
    teams: ApiTeam[];
    onClose: () => void;
    onEdit: (ticket: BacklogTicket) => void;
}

export default function TicketDetails({
    ticket,
    teams,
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
                        <div className={styles.heading}>
                            <p className={styles.eyebrow}>
                                VIEW TICKET
                            </p>
                            <h2 id="ticket-details-title" className={styles.title}>
                                Ticket #{ticket.id} · {ticket.title}
                            </h2>
                        </div>
                        <Button type="button" onClick={() => onEdit(ticket)}>
                            Edit Ticket
                        </Button>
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
                                {ticket.type}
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
                                {ticket.estimate_points ?? "-"} PTS
                            </p>
                        </div>

                        <div className={styles.field}>
                            <label>Status</label>
                            <p className={`${styles.fieldValue} ${styles.statusValue}`}>
                                {ticket.status.replace(/_/g, " ")}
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
                    <div className={styles.footerDivider} />
                </div>
            )}
        </Modal>
    );
}
