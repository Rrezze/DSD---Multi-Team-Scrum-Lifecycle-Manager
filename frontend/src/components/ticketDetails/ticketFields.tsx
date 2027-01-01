import { ChevronDownIcon } from "../icons/Icons";
import type {
    PriorityLevel,
    TicketType,
} from "../../features/productBacklog/productBacklogTypes";
import MarkdownText from "../markdown/markdownText";
import type { ApiTeam } from "../../features/teams/teamsTypes";
import { getStatusLabel, truncateBacklogTitle } from "../../features/productBacklog/productBacklogUtils";

import AssigneeList from "./assigneeList";
import styles from "./ticketFields.module.css";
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

// What the pop-up and the drawer pass on to the fields
export interface TicketFieldsOptions {
    teams: ApiTeam[];
    sprints?: { id: number; name: string }[];
    showPriority?: boolean;
    truncateTeamNames?: boolean;
    emptyEstimateLabel?: string;
}

interface TicketFieldsProps extends TicketFieldsOptions {
    ticket: TicketDetailsData;
}

/** The read-only fields of a ticket, for the pop-up (ViewTicket) and the backlog drawer. */
export default function TicketFields({
    ticket,
    teams,
    sprints = [],
    showPriority = false,
    truncateTeamNames = false,
    emptyEstimateLabel = "-",
}: TicketFieldsProps) {
    const showSprint = ticket.sprint !== undefined;
    const sprintName = ticket.sprint == null
        ? "No sprint"
        : sprints.find((sprint) => sprint.id === ticket.sprint)?.name
            ?? `Sprint #${ticket.sprint}`;
    const teamNames = ticket.teams.map((teamId, index) =>
        ticket.teamNames?.[index]
            ?? teams.find((team) => team.id === teamId)?.name
            ?? "Team name unavailable"
    );

    return (
        <div className={styles.fields}>
            <div className={`${styles.field} ${styles.fullWidth}`}>
                <label>Title</label>
                <p className={`${styles.fieldValue} ${styles.titleValue}`}>
                    {ticket.title}
                </p>
            </div>

            <div className={styles.row}>
                <div className={styles.field}>
                    <label>Type</label>
                    <p className={styles.fieldValue}>
                        {formatLabel(ticket.type)}
                    </p>
                </div>

                {ticket.type === "BUG" && (
                    <div className={`${styles.field} ${styles.version}`}>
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
            </div>

            <div className={styles.row}>
                <div className={styles.field}>
                    <label>Status</label>
                    <p className={styles.fieldValue}>
                        {getStatusLabel(ticket.status)}
                    </p>
                </div>

                {ticket.status === "DONE" && (
                    <div className={`${styles.field} ${styles.version}`}>
                        <label>Done in Version</label>
                        <p className={styles.fieldValue}>
                            {ticket.completed_in_version_name ?? "-"}
                        </p>
                    </div>
                )}

                <div className={styles.field}>
                    <label>Estimate Points</label>
                    <p className={styles.fieldValue}>
                        {ticket.estimate_points !== null
                            ? `${ticket.estimate_points} pts`
                            : emptyEstimateLabel}
                    </p>
                </div>
            </div>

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
                <div className={styles.descriptionValue}>
                    {ticket.description?.trim()
                        ? <MarkdownText text={ticket.description} />
                        : <p className={styles.placeholder}>No description provided.</p>}
                </div>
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
                            <AssigneeList names={ticket.assignee_names} />
                        </div>
                    )}
                </div>
            </details>
        </div>
    );
}
