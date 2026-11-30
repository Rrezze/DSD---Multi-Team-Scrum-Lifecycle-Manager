import { useEffect, useMemo, useState, type FormEvent } from "react";

import Button from "../../../../components/button/Button";
import Modal from "../../../../components/modal/Modal";
import type { ApiMembership } from "../../../teams/teamsApi";
import type { ApiTeam } from "../../../teams/teamsTypes";
import { UserRole, type ApiUser } from "../../../users/usersTypes";
import type {
    BoardTicket,
    BoardTicketType,
} from "../../teamBoardsTypes";
import type { UpdateTeamBoardTicketPayload } from "../../teamBoardsApi";
import styles from "./editTicket.module.css";

interface EditTicketProps {
    ticket: BoardTicket | null;
    tickets: BoardTicket[];
    teams: ApiTeam[];
    users: ApiUser[];
    memberships: ApiMembership[];
    sprintId: number;
    onClose: () => void;
    onSave: (ticketId: number, payload: UpdateTeamBoardTicketPayload) => Promise<void>;
    onDelete: (ticketId: number) => Promise<void>;
}

const ticketTypes: BoardTicketType[] = ["EPIC", "STORY", "TASK", "BUG"];

function getUserName(user: ApiUser): string {
    return `${user.first_name} ${user.last_name}`.trim() || user.username;
}

function getAllowedParentTypes(type: BoardTicketType): BoardTicketType[] {
    if (type === "STORY") return ["EPIC"];
    if (type === "TASK" || type === "BUG") return ["EPIC", "STORY"];
    return [];
}

export default function EditTicket({
    ticket,
    tickets,
    teams,
    users,
    memberships,
    sprintId,
    onClose,
    onSave,
    onDelete,
}: EditTicketProps) {
    const [type, setType] = useState<BoardTicketType>("STORY");
    const [title, setTitle] = useState("");
    const [description, setDescription] = useState("");
    const [estimate, setEstimate] = useState("");
    const [parent, setParent] = useState("");
    const [teamIds, setTeamIds] = useState<number[]>([]);
    const [assigneeIds, setAssigneeIds] = useState<number[]>([]);
    const [teamToAdd, setTeamToAdd] = useState("");
    const [assigneeToAdd, setAssigneeToAdd] = useState("");
    const [error, setError] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);

    useEffect(() => {
        if (!ticket) return;
        setType(ticket.type);
        setTitle(ticket.title);
        setDescription(ticket.description);
        setEstimate(
            ticket.estimatePoints === null ? "" : String(ticket.estimatePoints)
        );
        setParent(ticket.parent === null ? "" : String(ticket.parent));
        setTeamIds(ticket.teamIds);
        setAssigneeIds(ticket.assigneeIds);
        setTeamToAdd("");
        setAssigneeToAdd("");
        setError("");
    }, [ticket]);

    const availableParentTickets = useMemo(() => {
        const allowedTypes = getAllowedParentTypes(type);
        return tickets.filter(
            (item) => item.id !== ticket?.id && allowedTypes.includes(item.type)
        );
    }, [ticket?.id, tickets, type]);

    const eligibleAssigneeIds = useMemo(
        () =>
            new Set(
                memberships
                    .filter(
                        (membership) =>
                            membership.sprint === sprintId &&
                            teamIds.includes(membership.team)
                    )
                    .map((membership) => membership.user)
            ),
        [memberships, sprintId, teamIds]
    );
    const availableAssignees = useMemo(
        () =>
            users.filter(
                (user) =>
                    user.is_active &&
                    user.role === UserRole.DEVELOPER &&
                    eligibleAssigneeIds.has(user.id)
            ),
        [eligibleAssigneeIds, users]
    );
    const availableAssigneeIds = new Set(
        availableAssignees.map((user) => user.id)
    );

    const selectedAssignees = assigneeIds.map((id) => {
        const user = users.find((item) => item.id === id);
        return {
            id,
            name: user ? getUserName(user) : `User #${id}`,
        };
    });
    const invalidAssignees = selectedAssignees.filter(
        (assignee) => !availableAssigneeIds.has(assignee.id)
    );
    const assigneesToAdd = availableAssignees.filter(
        (user) => !assigneeIds.includes(user.id)
    );

    const handleAddTeam = (teamId: string) => {
        if (teamId) {
            const parsedId = Number(teamId);
            setTeamIds((current) =>
                current.includes(parsedId) ? current : [...current, parsedId]
            );
        }
        setTeamToAdd("");
    };

    const handleAddAssignee = (userId: string) => {
        if (userId) {
            const parsedId = Number(userId);
            setAssigneeIds((current) =>
                current.includes(parsedId) ? current : [...current, parsedId]
            );
        }
        setAssigneeToAdd("");
    };

    const handleTypeChange = (nextType: BoardTicketType) => {
        setType(nextType);
        const allowedTypes = getAllowedParentTypes(nextType);
        const selectedParent = tickets.find(
            (item) => item.id === Number(parent)
        );
        if (
            !allowedTypes.length ||
            (parent &&
                (!selectedParent || !allowedTypes.includes(selectedParent.type)))
        ) {
            setParent("");
        }
    };

    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!ticket || invalidAssignees.length > 0) return;

        const trimmedTitle = title.trim();
        const estimateValue = estimate.trim() === "" ? null : Number(estimate);
        if (!trimmedTitle) {
            setError("Title is required.");
            return;
        }
        if (
            estimateValue !== null &&
            (!Number.isInteger(estimateValue) || estimateValue < 0)
        ) {
            setError("Estimate must be a non-negative whole number.");
            return;
        }

        setError("");
        setIsSubmitting(true);
        try {
            await onSave(ticket.id, {
                type,
                title: trimmedTitle,
                description: description.trim(),
                estimate_points: estimateValue,
                parent: type === "EPIC" || !parent ? null : Number(parent),
                assignees: assigneeIds,
                teams: teamIds,
            });
        } catch (saveError) {
            setError(
                saveError instanceof Error
                    ? saveError.message
                    : "Unable to update the ticket."
            );
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleDelete = async () => {
        if (!ticket || !window.confirm(
            "Delete this ticket and its child tickets? This action cannot be undone."
        )) {
            return;
        }

        setError("");
        setIsDeleting(true);
        try {
            await onDelete(ticket.id);
        } catch (deleteError) {
            setError(
                deleteError instanceof Error
                    ? deleteError.message
                    : "Unable to delete the ticket."
            );
        } finally {
            setIsDeleting(false);
        }
    };

    return (
        <Modal isOpen={ticket !== null} onClose={onClose} labelledBy="edit-board-ticket-title">
            {ticket && (
                <div className={styles.container}>
                    <header className={styles.header}>
                        <p className={styles.eyebrow}>TICKET #{ticket.id}</p>
                        <h2 id="edit-board-ticket-title">Edit Ticket</h2>
                    </header>
                    <form className={styles.form} onSubmit={handleSubmit}>
                        <div className={styles.formGrid}>
                            <div className={`${styles.field} ${styles.fullWidth}`}>
                                <label htmlFor="board-ticket-title">Title *</label>
                                <input
                                    id="board-ticket-title"
                                    value={title}
                                    onChange={(event) => setTitle(event.target.value)}
                                    required
                                />
                            </div>
                            <div className={styles.field}>
                                <label htmlFor="board-ticket-type">Ticket type</label>
                                <select
                                    id="board-ticket-type"
                                    value={type}
                                    onChange={(event) => {
                                        const nextType = ticketTypes.find(
                                            (option) => option === event.target.value
                                        );
                                        if (nextType) handleTypeChange(nextType);
                                    }}
                                >
                                    {ticketTypes.map((ticketType) => (
                                        <option key={ticketType} value={ticketType}>
                                            {ticketType[0] + ticketType.slice(1).toLowerCase()}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div className={styles.field}>
                                <label htmlFor="board-ticket-estimate">
                                    Estimate <span className={styles.optional}>(optional)</span>
                                </label>
                                <div className={styles.estimateInput}>
                                    <input
                                        id="board-ticket-estimate"
                                        type="number"
                                        min="0"
                                        step="1"
                                        value={estimate}
                                        onChange={(event) => setEstimate(event.target.value)}
                                        placeholder="Not estimated"
                                    />
                                    <span>points</span>
                                </div>
                            </div>
                            <div className={`${styles.field} ${styles.fullWidth}`}>
                                <label htmlFor="board-ticket-description">Description</label>
                                <textarea
                                    id="board-ticket-description"
                                    rows={4}
                                    value={description}
                                    onChange={(event) => setDescription(event.target.value)}
                                />
                            </div>
                            {type !== "EPIC" && (
                                <div className={`${styles.field} ${styles.fullWidth}`}>
                                    <label htmlFor="board-ticket-parent">Parent ticket</label>
                                    <select
                                        id="board-ticket-parent"
                                        value={parent}
                                        onChange={(event) => setParent(event.target.value)}
                                    >
                                        <option value="">No parent selected</option>
                                        {parent &&
                                            !availableParentTickets.some(
                                                (item) => item.id === Number(parent)
                                            ) && (
                                                <option value={parent}>
                                                    {ticket.parentType ?? "Ticket"} #{parent}
                                                    {ticket.parentTitle ? ` · ${ticket.parentTitle}` : ""}
                                                </option>
                                            )}
                                        {availableParentTickets.map((item) => (
                                            <option key={item.id} value={item.id}>
                                                {item.type} #{item.id} · {item.title}
                                            </option>
                                        ))}
                                    </select>
                                    <p className={styles.hint}>
                                        {type === "STORY"
                                            ? "Only epics can be the parent of a story."
                                            : "Only epics or stories can be the parent of a task or bug."}
                                    </p>
                                </div>
                            )}
                            <div className={styles.field}>
                                <label>Teams</label>
                                <div className={styles.chipBox}>
                                    {teamIds.map((id) => (
                                        <span className={styles.chip} key={id}>
                                            {teams.find((team) => team.id === id)?.name ??
                                                `Team #${id}`}
                                            <button
                                                type="button"
                                                aria-label={`Remove ${teams.find((team) => team.id === id)?.name ?? `Team ${id}`}`}
                                                onClick={() =>
                                                    setTeamIds((current) =>
                                                        current.filter((teamId) => teamId !== id)
                                                    )
                                                }
                                            >
                                                ×
                                            </button>
                                        </span>
                                    ))}
                                    <select
                                        className={styles.addSelect}
                                        aria-label="Add team"
                                        value={teamToAdd}
                                        onChange={(event) => handleAddTeam(event.target.value)}
                                    >
                                        <option value="">+ Add Team</option>
                                        {teams
                                            .filter((team) => !teamIds.includes(team.id))
                                            .map((team) => (
                                                <option key={team.id} value={team.id}>
                                                    {team.name}
                                                </option>
                                            ))}
                                    </select>
                                </div>
                            </div>
                            <div className={styles.field}>
                                <label>Assignees</label>
                                <div className={styles.chipBox}>
                                    {selectedAssignees.map((assignee) => (
                                        <span className={styles.chip} key={assignee.id}>
                                            <span className={styles.avatar}>
                                                {assignee.name
                                                    .split(/\s+/)
                                                    .map((part) => part[0] ?? "")
                                                    .join("")
                                                    .slice(0, 2)
                                                    .toUpperCase()}
                                            </span>
                                            {assignee.name}
                                            <button
                                                type="button"
                                                aria-label={`Remove ${assignee.name}`}
                                                onClick={() =>
                                                    setAssigneeIds((current) =>
                                                        current.filter((id) => id !== assignee.id)
                                                    )
                                                }
                                            >
                                                ×
                                            </button>
                                        </span>
                                    ))}
                                    <select
                                        className={styles.addSelect}
                                        aria-label="Add assignee"
                                        value={assigneeToAdd}
                                        onChange={(event) =>
                                            handleAddAssignee(event.target.value)
                                        }
                                        disabled={assigneesToAdd.length === 0}
                                    >
                                        <option value="">+ Add</option>
                                        {assigneesToAdd.map((user) => (
                                            <option key={user.id} value={user.id}>
                                                {getUserName(user)}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>
                        </div>
                        {invalidAssignees.length > 0 && (
                            <p className={styles.error} role="alert">
                                Remove ineligible assignees before saving:{" "}
                                {invalidAssignees.map(({ name }) => name).join(", ")}.
                                They must be active Developers who belong to a selected team
                                for this sprint.
                            </p>
                        )}
                        {error && <p className={styles.error} role="alert">{error}</p>}
                        <footer className={styles.actions}>
                            <Button
                                type="button"
                                variant="danger"
                                onClick={() => void handleDelete()}
                                disabled={isSubmitting || isDeleting}
                            >
                                {isDeleting ? "Deleting..." : "Delete Ticket"}
                            </Button>
                            <div className={styles.actionGroup}>
                                <Button
                                    type="button"
                                    variant="secondary"
                                    onClick={onClose}
                                    disabled={isSubmitting || isDeleting}
                                >
                                    Cancel
                                </Button>
                                <Button
                                    type="submit"
                                    disabled={
                                        isSubmitting ||
                                        isDeleting ||
                                        invalidAssignees.length > 0
                                    }
                                >
                                    {isSubmitting ? "Saving..." : "Save"}
                                </Button>
                            </div>
                        </footer>
                    </form>
                </div>
            )}
        </Modal>
    );
}
