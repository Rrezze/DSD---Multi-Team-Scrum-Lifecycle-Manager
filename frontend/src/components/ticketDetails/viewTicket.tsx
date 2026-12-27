
import { useEffect, useState } from "react";
import Modal from "../modal/Modal";
import modalStyles from "../modal/Modal.module.css";
import Button from "../button/Button";
import { getProductVersion } from "../../features/settings/settingsApi";
import LoadingSpinner from "../loadingSpinner/loadingSpinner";
import { getUser } from "../../features/users/usersApi";
import { getUserName } from "../../features/users/usersTypes";
import type {
    PriorityLevel,
    TicketType,
} from "../../features/productBacklog/productBacklogTypes";
import type { ApiTeam } from "../../features/teams/teamsTypes";
import { truncateBacklogTitle } from "../../features/productBacklog/productBacklogUtils";

import styles from "./viewTicket.module.css";
import { formatLabel } from "../../utils/stringUtils";

export interface TicketDetailsData {
    id: number;
    type: TicketType;
    title: string;
    description: string | null;
    estimate_points: number | null;
    status: string;
    completed_in_version?: number | null;
    found_in?: number | null;
    teams: number[];
    // null in the product backlog
    sprint?: number | null;
    priority_level?: PriorityLevel | null;
    parent?: number | null;
    parentTitle?: string | null;
    parentType?: TicketType | null;
    assigneeNames?: string[];
    teamNames?: string[];
    created_by?: number;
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
    const [doneVersionLabel, setDoneVersionLabel] = useState("-");
    const [foundVersionLabel, setFoundVersionLabel] = useState("-");
    const [createdByLabel, setCreatedByLabel] = useState("-");
    const createdById = ticket?.created_by ?? null;
    const completedVersionId = ticket?.status === "DONE"
        ? ticket.completed_in_version ?? null
        : null;
    const foundVersionId = ticket?.type === "BUG"
        ? ticket.found_in ?? null
        : null;

    useEffect(() => {
        let cancelled = false;
        if (completedVersionId === null) {
            setDoneVersionLabel("-");
            return;
        }

        setDoneVersionLabel("");
        void getProductVersion(completedVersionId)
            .then((version) => {
                if (cancelled) return;
                setDoneVersionLabel(version.name || `Version #${version.id}`);
            })
            .catch((error: unknown) => {
                if (cancelled) return;
                setDoneVersionLabel(
                    error instanceof Error
                        ? `Version unavailable: ${error.message}`
                        : "Version unavailable."
                );
            });

        return () => {
            cancelled = true;
        };
    }, [completedVersionId]);

    useEffect(() => {
        let cancelled = false;
        if (foundVersionId === null) {
            setFoundVersionLabel("-");
            return;
        }

        setFoundVersionLabel("");
        void getProductVersion(foundVersionId)
            .then((version) => {
                if (cancelled) return;
                setFoundVersionLabel(version.name || `Version #${version.id}`);
            })
            .catch((error: unknown) => {
                if (cancelled) return;
                setFoundVersionLabel(
                    error instanceof Error
                        ? `Version unavailable: ${error.message}`
                        : "Version unavailable."
                );
            });

        return () => {
            cancelled = true;
        };
    }, [foundVersionId]);

    useEffect(() => {
        let cancelled = false;
        if (createdById === null) {
            setCreatedByLabel("-");
            return;
        }

        setCreatedByLabel("");
        void getUser(createdById)
            .then((user) => {
                if (cancelled) return;
                setCreatedByLabel(getUserName(user));
            })
            .catch((error: unknown) => {
                if (cancelled) return;
                setCreatedByLabel(
                    error instanceof Error
                        ? `User unavailable: ${error.message}`
                        : "User unavailable."
                );
            });

        return () => {
            cancelled = true;
        };
    }, [createdById]);

    const showSprint = ticket?.sprint !== undefined;
    // Fields between Description and Sprint, in rows of two.
    const fieldsBeforeSprint =
        Number(showPriority) +
        1 +
        1 +
        Number(ticket?.status === "DONE") +
        Number(ticket?.parent !== undefined);
    // Sprint always ends its row, so Teams starts on the row below.
    const sprintFieldClassName = `${styles.field}${
        fieldsBeforeSprint % 2 === 0 ? ` ${styles.fullWidth}` : ""
    }`;
    const fieldsBeforeTeams =
        (showSprint ? 0 : fieldsBeforeSprint) +
        Number(ticket?.assigneeNames !== undefined);
    const teamsFieldClassName = `${styles.field}${
        fieldsBeforeTeams % 2 === 0 ? ` ${styles.fullWidth}` : ""
    }`;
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
                                View the chosen ticket's details
                            </p>
                        </div>
                    </header>
                    <div className={`${styles.details} ${modalStyles.scrollArea}`}>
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

                        <div className={styles.field}>
                            <label>Created by</label>
                            <p className={styles.fieldValue}>
                                {createdByLabel || <LoadingSpinner label="Loading user..." />}
                            </p>
                        </div>

                        {ticket.type === "BUG" && (
                            <div className={styles.field}>
                                <label>Found in version</label>
                                <p className={styles.fieldValue}>
                                    {foundVersionLabel || <LoadingSpinner label="Loading version..." />}
                                </p>
                            </div>
                        )}

                        <div className={`${styles.field} ${styles.descriptionField}`}>
                            <label>Description</label>
                            <p className={`${styles.descriptionValue} ${!ticket.description ? styles.placeholder : ""}`}>
                                {ticket.description || "No description provided."}
                            </p>
                        </div>

                        {showPriority && (
                            <div className={styles.field}>
                                <label>Priority</label>
                                <p className={styles.fieldValue}>
                                    {ticket.priority_level ? (
                                        <span
                                            className={`${styles.priorityBadge} ${styles[ticket.priority_level.toLowerCase()]}`}
                                        >
                                            {formatLabel(ticket.priority_level)}
                                        </span>
                                    ) : "-"}
                                </p>
                            </div>
                        )}

                        <div className={styles.field}>
                            <label>Estimate</label>
                            <p className={styles.fieldValue}>
                                {ticket.estimate_points !== null
                                    ? `${ticket.estimate_points} pts`
                                    : emptyEstimateLabel}
                            </p>
                        </div>

                        <div className={styles.field}>
                            <label>Status</label>
                            <p className={styles.fieldValue}>
                                {formatLabel(ticket.status.replace(/_/g, " "))}
                            </p>
                        </div>

                        {ticket.status === "DONE" && (
                            <div className={styles.field}>
                                <label>Done in Version</label>
                                <p className={styles.fieldValue}>
                                    {doneVersionLabel || <LoadingSpinner label="Loading version..." />}
                                </p>
                            </div>
                        )}

                        {ticket.parent !== undefined && (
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
                        )}

                        {showSprint && (
                            <div className={sprintFieldClassName}>
                                <label>Sprint</label>
                                <p className={styles.fieldValue}>{sprintName}</p>
                            </div>
                        )}

                        {ticket.assigneeNames && (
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
                        )}

                        <div className={teamsFieldClassName}>
                            <label>Teams</label>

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
