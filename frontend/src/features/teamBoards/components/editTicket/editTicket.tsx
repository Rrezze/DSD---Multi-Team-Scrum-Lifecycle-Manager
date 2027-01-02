import { useLayoutEffect, useMemo, useState } from "react";

import SharedEditTicket from "../../../../components/ticketEdit/editTicket";
import type {
    EditTicketData,
    EditTicketFormPayload,
    EditTicketStatusOption,
} from "../../../../components/ticketEdit/ticketForm";
import type { ApiMembership } from "../../../teams/teamsApi";
import type { ApiTeam } from "../../../teams/teamsTypes";
import { UserRole, type ApiUser } from "../../../users/usersTypes";
import type { UpdateTeamBoardTicketPayload } from "../../teamBoardsApi";
import type { BoardTicket, BoardTicketStatus } from "../../teamBoardsTypes";
import styles from "./editTicket.module.css";

interface EditTicketProps {
    ticket: BoardTicket | null;
    tickets: BoardTicket[];
    teams: ApiTeam[];
    availableTeams: ApiTeam[];
    users: ApiUser[];
    memberships: ApiMembership[];
    sprintId: number;
    statusOptions: readonly {
        status: BoardTicketStatus;
        label: string;
    }[];
    onClose: () => void;
    onSave: (ticketId: number, payload: UpdateTeamBoardTicketPayload) => Promise<void>;
}

function getUserName(user: ApiUser): string {
    return `${user.first_name} ${user.last_name}`.trim() || user.username;
}

export default function EditTicket({
    ticket,
    tickets,
    teams,
    availableTeams,
    users,
    memberships,
    sprintId,
    statusOptions,
    onClose,
    onSave,
}: EditTicketProps) {
    const [teamIds, setTeamIds] = useState<number[]>([]);
    const [assigneeIds, setAssigneeIds] = useState<number[]>([]);
    const [teamToAdd, setTeamToAdd] = useState("");
    const [assigneeToAdd, setAssigneeToAdd] = useState("");

    const sharedTicket = useMemo<EditTicketData | null>(
        () =>
            ticket
                ? {
                    id: ticket.id,
                    type: ticket.type,
                    title: ticket.title,
                    description: ticket.description,
                    estimate_points: ticket.estimatePoints,
                    parent: ticket.parent,
                    parentTitle: ticket.parentTitle,
                    parentType: ticket.parentType,
                    status: ticket.status,
                    teams: ticket.teamIds,
                    priority_level: ticket.priority_level,
                    found_in: ticket.foundIn,
                }
                : null,
        [ticket]
    );
    const sharedTickets = useMemo(
        () =>
            tickets.map((item) => ({
                id: item.id,
                type: item.type,
                title: item.title,
            })),
        [tickets]
    );
    const sharedStatusOptions = useMemo<EditTicketStatusOption[]>(
        () =>
            statusOptions.map(({ status, label }) => ({
                value: status,
                label,
            })),
        [statusOptions]
    );

    // Before the form is shown, so the teams don't appear after the other fields
    useLayoutEffect(() => {
        if (!ticket) return;
        setTeamIds(ticket.teamIds);
        setAssigneeIds(ticket.assigneeIds);
        setTeamToAdd("");
        setAssigneeToAdd("");
    }, [ticket]);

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
    const haveTeamsChanged = ticket !== null && (
        teamIds.length !== ticket.teamIds.length ||
        teamIds.some((id) => !ticket.teamIds.includes(id))
    );
    // Changing the teams removes the assignees who aren't in them (UC-12).
    // Otherwise the ticket keeps the ones it already had, e.g. a Developer who
    // changed team.
    const removedAssignees = selectedAssignees.filter(
        ({ id }) =>
            !availableAssigneeIds.has(id) &&
            (haveTeamsChanged || !ticket?.assigneeIds.includes(id))
    );
    const haveAssigneesChanged = ticket !== null && (
        removedAssignees.length > 0 ||
        assigneeIds.length !== ticket.assigneeIds.length ||
        assigneeIds.some((id) => !ticket.assigneeIds.includes(id))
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

    const additionalFields = (
        <>
            <div className={styles.field}>
                <label>Assigned Teams</label>
                <div className={styles.chipBox}>
                    {teamIds.map((id) => {
                        const name =
                            teams.find((team) => team.id === id)?.name ?? `Team #${id}`;
                        return (
                            <span className={styles.chip} key={id}>
                                {name}
                                <button
                                    type="button"
                                    aria-label={`Remove ${name}`}
                                    onClick={() =>
                                        setTeamIds((current) =>
                                            current.filter((teamId) => teamId !== id)
                                        )
                                    }
                                >
                                    ×
                                </button>
                            </span>
                        );
                    })}
                    <select
                        className={styles.addSelect}
                        aria-label="Add team"
                        value={teamToAdd}
                        onChange={(event) => handleAddTeam(event.target.value)}
                    >
                        <option value="">+ Add Team</option>
                        {availableTeams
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
            {removedAssignees.length > 0 && (
                <p className={styles.removalWarning} role="status">
                    {removedAssignees.map(({ name }) => name).join(", ")} will be removed
                    from the ticket when you save, because they are not in its teams for
                    this sprint.
                </p>
            )}
        </>
    );

    const handleSave = async (
        ticketId: number,
        payload: EditTicketFormPayload
    ) => {
        if (!payload.priority_level) {
            throw new Error("Priority is required.");
        }
        const status = statusOptions.find(
            (option) => option.status === payload.status
        )?.status;
        if (!status) {
            throw new Error("Select a valid status.");
        }

        await onSave(ticketId, {
            type: payload.type,
            priority_level: payload.priority_level,
            status,
            title: payload.title,
            description: payload.description,
            estimate_points: payload.estimate_points,
            parent: payload.type === "EPIC" ? null : payload.parent,
            assignees: assigneeIds.filter(
                (id) => !removedAssignees.some((assignee) => assignee.id === id)
            ),
            teams: teamIds,
            found_in: payload.found_in,
        });
    };

    return (
        <SharedEditTicket
            ticket={sharedTicket}
            tickets={sharedTickets}
            showPriority
            showStatus
            editableStatus
            statusOptions={sharedStatusOptions}
            showTeams={false}
            estimateRequired={false}
            priorityRequiredMessage="Priority is required."
            submitLabel="Save"
            additionalFields={additionalFields}
            haveAdditionalFieldsChanged={haveTeamsChanged || haveAssigneesChanged}
            onClose={onClose}
            onSave={handleSave}
        />
    );
}
