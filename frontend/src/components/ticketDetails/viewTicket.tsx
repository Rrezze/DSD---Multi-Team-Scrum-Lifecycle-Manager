
import Modal from "../modal/Modal";
import modalStyles from "../modal/Modal.module.css";
import Button from "../button/Button";
import { ChevronDownIcon } from "../icons/Icons";
import type {
    PriorityLevel,
    TicketType,
} from "../../features/productBacklog/productBacklogTypes";
import type { ApiTeam } from "../../features/teams/teamsTypes";
import { getStatusLabel, truncateBacklogTitle } from "../../features/productBacklog/productBacklogUtils";

import styles from "./viewTicket.module.css";
import { formatLabel } from "../../utils/stringUtils";

export interface TicketDetailsData {
    id: number;
    type: TicketType;
    title: string;
    description: string | null;
    estimate_points: number | null;
    status: string;
    completed_in_version_name?: string | null;
    found_in_name?: string | null;
    teams: number[];
    // null in the product backlog
    sprint?: number | null;
    priority_level?: PriorityLevel | null;
    parent?: number | null;
    parent_title?: string | null;
    parent_type?: TicketType | null;
    assignee_names?: string[];
    teamNames?: string[];
    created_by_name?: string;
}

interface TicketDetailsProps<TTicket extends TicketDetailsData> {
    ticket: TTicket | null;
    teams: ApiTeam[];
    sprints?: { id: number; name: string }[];
    canEdit?: boolean;
    showPriority?: boolean;
    truncateTeamNames?: boolean;
    headerTitle?: string;
    emptyEstimateLabel?: string;
    onClose: () => void;
    onEdit: (ticket: TTicket) => void;
}

function getInitials(name: string): string {
    return name
        .split(/\s+/)
        .map((part) => part[0] ?? "")
        .join("")
        .slice(0, 2)
        .toUpperCase();
}

export default function TicketDetails<TTicket extends TicketDetailsData>({
    ticket,
    teams,
    sprints = [],
    canEdit = false,
    showPriority = false,
    truncateTeamNames = false,
    headerTitle,
    emptyEstimateLabel = "-",
    onClose,
    onEdit
}: TicketDetailsProps<TTicket>) {
    const showSprint = ticket?.sprint !== undefined;
    const sprintName = ticket?.sprint == null
        ? "No sprint"
        : sprints.find((sprint) => sprint.id === ticket.sprint)?.name
            ?? `Sprint #${ticket.sprint}`;
    const teamNames = ticket?.teams.map((teamId, index) =>
        ticket.teamNames?.[index]
            ?? teams.find((team) => team.id === teamId)?.name
            ?? "Team name unavailable"
    ) ?? [];

    return (
        <Modal
            isOpen={ticket !== null}
            onClose={onClose}
            labelledBy="ticket-details-title"
            fixedLayout
            showCloseButton={false}
        >
            {ticket && (
                <div className={`${styles.container} ${modalStyles.content}`}>
                    <header className={modalStyles.header}>
                        <div className="form-title">
                            <h2 id="ticket-details-title">
                                {headerTitle ?? `View Ticket #${ticket.id}`}
                            </h2>
                            <p className="form-description">
                                Created by: {ticket.created_by_name ?? "-"}
                            </p>
                        </div>
                    </header>
                    <div className={`${styles.details} ${modalStyles.scrollArea}`}>
                        <div className={`${styles.field} ${styles.fullWidth}`}>
                            <label>Title</label>
                            <p className={`${styles.fieldValue} ${styles.titleValue}`}>
                                {ticket.title}
                            </p>
                        </div>

                        <div className={`${styles.field} ${ticket.type === "BUG" ? "" : styles.fullWidth}`}>
                            <label>Type</label>
                            <p className={styles.fieldValue}>
                                {formatLabel(ticket.type)}
                            </p>
                        </div>

                        {ticket.type === "BUG" && (
                            <div className={styles.field}>
                                <label>Found in Version</label>
                                <p className={styles.fieldValue}>
                                    {ticket.found_in_name ?? "-"}
                                </p>
                            </div>
                        )}

                        {showPriority && (
                            <div className={styles.field}>
                                <label>Priority</label>
                                <p className={styles.fieldValue}>
                                    {ticket.priority_level ? formatLabel(ticket.priority_level) : "-"}
                                </p>
                            </div>
                        )}

                        <div className={`${styles.field} ${showPriority ? "" : styles.fullWidth}`}>
                            <label>Estimate Points</label>
                            <p className={styles.fieldValue}>
                                {ticket.estimate_points !== null
                                    ? `${ticket.estimate_points} pts`
                                    : emptyEstimateLabel}
                            </p>
                        </div>

                        <div className={`${styles.field} ${ticket.status === "DONE" ? "" : styles.fullWidth}`}>
                            <label>Status</label>
                            <p className={styles.fieldValue}>
                                {getStatusLabel(ticket.status)}
                            </p>
                        </div>

                        {ticket.status === "DONE" && (
                            <div className={styles.field}>
                                <label>Done in Version</label>
                                <p className={styles.fieldValue}>
                                    {ticket.completed_in_version_name ?? "-"}
                                </p>
                            </div>
                        )}

                        {ticket.type !== "EPIC" && ticket.parent !== undefined && (
                            <div className={`${styles.field} ${styles.fullWidth}`}>
                                <label>Parent</label>
                                <p className={styles.fieldValue}>
                                    {ticket.parent === null
                                        ? "No parent"
                                        : `(#${ticket.parent}${
                                            ticket.parent_type ? ` - ${formatLabel(ticket.parent_type)}` : ""
                                        }) ${ticket.parent_title ?? ""}`}
                                </p>
                            </div>
                        )}

                        <details className={`${styles.accordion} ${styles.fullWidth}`} open>
                            <summary>
                                Description
                                <ChevronDownIcon size={16} />
                            </summary>
                            <p className={`${styles.descriptionValue} ${!ticket.description ? styles.placeholder : ""}`}>
                                {ticket.description || "No description provided."}
                            </p>
                        </details>

                        <details className={`${styles.accordion} ${styles.fullWidth}`} open>
                            <summary>
                                Sprint
                                <ChevronDownIcon size={16} />
                            </summary>
                            <div className={styles.accordionFields}>
                                {showSprint && (
                                    <div className={styles.field}>
                                        <label>Assigned Sprint</label>
                                        <p className={styles.fieldValue}>{sprintName}</p>
                                    </div>
                                )}

                                <div className={styles.field}>
                                    <label>Assigned Teams</label>

                                    <div className={styles.teamList}>
                                        {ticket.teams.length > 0 ? (
                                            truncateTeamNames ? (
                                                <span
                                                    className={styles.teamBadge}
                                                    title={teamNames.join(", ")}
                                                    aria-label={teamNames.join(", ")}
                                                >
                                                    {truncateBacklogTitle(
                                                        teamNames.join(", "),
                                                        40
                                                    )}
                                                </span>
                                            ) : (
                                                teamNames.map((teamName, index) => (
                                                    <span
                                                        key={ticket.teams[index]}
                                                        className={styles.teamBadge}
                                                    >
                                                        {teamName}
                                                    </span>
                                                ))
                                            )
                                        ) : (
                                            <p className={styles.fieldValue}>No teams assigned</p>
                                        )}
                                    </div>
                                </div>

                                {ticket.assignee_names && (
                                    <div className={styles.field}>
                                        <label>Assignees</label>
                                        <div className={styles.assigneeList}>
                                            {ticket.assignee_names.length > 0 ? (
                                                ticket.assignee_names.map((name, index) => (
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
                                )}
                            </div>
                        </details>
                    </div>
                    <footer className={modalStyles.footer}>
                        <Button type="button" variant="secondary" onClick={onClose}>
                            Cancel
                        </Button>
                        {canEdit && (
                            <Button type="button" onClick={() => onEdit(ticket)}>
                                Edit Ticket
                            </Button>
                        )}
                    </footer>
                </div>
            )}
        </Modal>
    );
}
