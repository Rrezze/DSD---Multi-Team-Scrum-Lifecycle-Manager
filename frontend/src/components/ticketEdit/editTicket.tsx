
import {
    useEffect,
    useLayoutEffect,
    useRef,
    useState,
    type FormEvent,
    type ReactNode,
} from "react";

import Button from "../button/Button";
import { ChevronDownIcon } from "../icons/Icons";
import Modal from "../modal/Modal";
import { getRemovedAssigneeNames } from "../removalWarning/removedAssignees";
import useRemovalWarning from "../removalWarning/useRemovalWarning";
import SprintSelect from "../sprintSelect/sprintSelect";
import modalStyles from "../modal/Modal.module.css";

import { updateTicket } from "../../features/productBacklog/productBacklogApi";
import { getStatusLabel, truncateBacklogTitle } from "../../features/productBacklog/productBacklogUtils";
import { getTeams } from "../../features/teams/teamsApi";
import LoadingSpinner from "../loadingSpinner/loadingSpinner";
import { getProductVersions } from "../../features/settings/settingsApi";
import type { ProductVersion } from "../../features/settings/settingsTypes";
import type {
    BacklogTicket,
    UpdateTicketPayload,
    TicketFormErrors,
    TicketType,
    PriorityLevel,
} from "../../features/productBacklog/productBacklogTypes";
import type { ApiSprint } from "../../features/sprintPlanning/sprintPlanningTypes";
import type { ApiTeam } from "../../features/teams/teamsTypes";
import styles from "./editTicket.module.css";
import { formatLabel } from "../../utils/stringUtils";

const MAX_PARENT_OPTION_CHARACTERS = 60;

export interface EditTicketData {
    id: number;
    type: TicketType;
    title: string;
    description: string | null;
    estimate_points: number | null;
    parent: number | null;
    parentTitle?: string | null;
    parentType?: TicketType | null;
    status: string;
    teams: number[];
    // The ticket's sprint, or null in the product backlog. Decides which
    // teams can be picked (teams are per sprint, TEAM-5a).
    sprint?: number | null;
    // Used to warn when changing sprint or teams removes some of them.
    assignees?: number[];
    priority_level?: PriorityLevel | null;
    found_in?: number | null;
}

type ParentTicketOption = Pick<EditTicketData, "id" | "title"> & {
    type: TicketType | null;
};

export interface EditTicketFormPayload {
    type: TicketType;
    title: string;
    description: string;
    estimate_points: number | null;
    parent: number | null;
    teams: number[];
    // only when it was changed
    sprint?: number | null;
    priority_level?: PriorityLevel;
    status?: string;
    found_in?: number | null;
}

export interface EditTicketStatusOption {
    value: string;
    label: string;
}

interface EditTicketProps {
    ticket: EditTicketData | null;
    tickets: Pick<EditTicketData, "id" | "type" | "title">[];
    showPriority?: boolean;
    showStatus?: boolean;
    editableStatus?: boolean;
    statusOptions?: readonly EditTicketStatusOption[];
    showSprint?: boolean;
    sprints?: ApiSprint[];
    isLoadingSprints?: boolean;
    sprintsError?: string;
    // Returns why the ticket can't be moved between these sprints, if so.
    getSprintMoveError?: (from: number | null, to: number | null) => string | undefined;
    showTeams?: boolean;
    truncateTeamNames?: boolean;
    estimateRequired?: boolean;
    priorityRequiredMessage?: string;
    submitLabel?: string;
    additionalFields?: ReactNode;
    additionalValidationError?: string;
    onSave?: (ticketId: number, payload: EditTicketFormPayload) => Promise<void>;
    onClose: () => void;
    onSuccess?: (ticket: BacklogTicket) => void;
}

export default function EditTicket({
    ticket,
    tickets,
    showPriority = false,
    showStatus = true,
    editableStatus = false,
    statusOptions,
    showSprint = false,
    sprints = [],
    isLoadingSprints = false,
    sprintsError = "",
    getSprintMoveError,
    showTeams = true,
    truncateTeamNames = false,
    estimateRequired = true,
    priorityRequiredMessage = "Priority level is required.",
    submitLabel = "Save Changes",
    additionalFields,
    additionalValidationError,
    onSave,
    onClose,
    onSuccess,
}: EditTicketProps) {

    // 1. State declarations
    const [ticketType, setTicketType] = useState<TicketType>("STORY");
    const [priorityLevel, setPriorityLevel] = useState<PriorityLevel | "">("");
    const [title, setTitle] = useState("");
    const [description, setDescription] = useState("");
    const [estimatePoints, setEstimatePoints] = useState("");
    const [status, setStatus] = useState("");
    const [statusError, setStatusError] = useState("");
    const [parent, setParent] = useState("");
    const [errors, setErrors] = useState<TicketFormErrors>({});
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [apiError, setApiError] = useState("");
    const [availableTeams, setAvailableTeams] = useState<ApiTeam[]>([]);
    const [selectedSprintId, setSelectedSprintId] = useState<number | null>(
        ticket?.sprint ?? null
    );
    const [selectedTeamIds, setSelectedTeamIds] = useState<number[]>([]);
    const [isLoadingTeams, setIsLoadingTeams] = useState(false);
    const [teamsError, setTeamsError] = useState("");
    const [foundIn, setFoundIn] = useState("");
    const [productVersions, setProductVersions] = useState<ProductVersion[]>([]);
    const [isLoadingVersions, setIsLoadingVersions] = useState(false);
    const [isChangingSprint, setIsChangingSprint] = useState(false);
    const [sprintChangeError, setSprintChangeError] = useState("");
    const { confirmRemoval, removalWarning } = useRemovalWarning();
    // Prevents a late answer from changing the form after it was closed.
    const sprintChangeRequest = useRef(0);
    const titleTextarea = useRef<HTMLTextAreaElement>(null);
    const initializedTicketId = useRef<number | null>(null);

    // 2. Populate the form when a ticket is selected
    useEffect(() => {
        if (!ticket) {
            initializedTicketId.current = null;
            return;
        }
        if (initializedTicketId.current === ticket.id) return;
        initializedTicketId.current = ticket.id;

        setTicketType(ticket.type);
        setPriorityLevel(ticket.priority_level ?? "");
        setTitle(ticket.title);
        setDescription(ticket.description ?? "");
        setEstimatePoints(
            ticket.estimate_points !== null
                ? String(ticket.estimate_points)
                : ""
        );
        setStatus(ticket.status);
        setStatusError("");
        setSelectedSprintId(ticket.sprint ?? null);
        setSelectedTeamIds(ticket.teams ?? []);
        setFoundIn(
            ticket.type === "BUG" && ticket.found_in != null
                ? String(ticket.found_in)
                : ""
        );
        setParent(
            ticket.parent !== null ? String(ticket.parent) : ""
        );

        setErrors({});
        setApiError("");
    }, [ticket]);

    useLayoutEffect(() => {
        const textarea = titleTextarea.current;
        if (!textarea) return;

        textarea.style.height = "auto";
        textarea.style.height = `${textarea.scrollHeight}px`;
    }, [ticket, title]);

    const ticketId = ticket?.id;
    const ticketSprint = ticket?.sprint ?? null;
    const currentSprint = sprints.find((sprint) => sprint.id === ticketSprint);
    // A finished sprint can't be changed: its tickets can't leave it, and no
    // ticket can be moved into it (BR-11).
    const isSprintLocked = currentSprint?.status === "Finished";
    const selectableSprints = sprints
        .filter((sprint) => sprint.status !== "Finished")
        .sort((a, b) => a.start_date.localeCompare(b.start_date));

    // Fetch the available teams when a ticket is opened. After that they only
    // change with the sprint (handleSprintChange).
    useEffect(() => {
        if (!showTeams || ticketId === undefined) return;

        let isMounted = true;

        const fetchTeams = async () => {
            try {
                setIsLoadingTeams(true);
                setTeamsError("");

                // A ticket in a sprint can only get the teams of that sprint;
                // a ticket in the product backlog any active team.
                const data = ticketSprint !== null
                    ? await getTeams({ sprint: ticketSprint })
                    : await getTeams();

                if (isMounted) {
                    setAvailableTeams(data);
                }
            } catch (error) {
                if (isMounted) {
                    setTeamsError(
                        error instanceof Error
                            ? error.message
                            : "Unable to load teams."
                    );
                }
            } finally {
                if (isMounted) {
                    setIsLoadingTeams(false);
                }
            }
        };

        void fetchTeams();

        return () => {
            isMounted = false;
        };
    }, [showTeams, ticketId, ticketSprint]);

    // A ticket can only have teams of its sprint (BR-14), so the teams that
    // aren't in the new one are removed, after a warning.
    const handleSprintChange = async (sprintId: number | null) => {
        if (sprintId === selectedSprintId) return;
        const moveError = getSprintMoveError?.(ticketSprint, sprintId);
        setSprintChangeError(moveError ?? "");
        if (moveError) return;

        const requestId = ++sprintChangeRequest.current;
        setIsChangingSprint(true);
        try {
            const teams = sprintId !== null
                ? await getTeams({ sprint: sprintId })
                : await getTeams();
            if (sprintChangeRequest.current !== requestId) return;

            // In the product backlog a ticket can have any team.
            const removedTeamIds = sprintId === null
                ? []
                : selectedTeamIds.filter((id) => !teams.some((team) => team.id === id));
            if (removedTeamIds.length > 0) {
                const allTeams = await getTeams({ includeInactive: true });
                if (sprintChangeRequest.current !== requestId) return;
                const confirmed = await confirmRemoval({
                    title: "Change sprint?",
                    confirmLabel: "Change Sprint",
                    sprintName: sprints.find((sprint) => sprint.id === sprintId)?.name,
                    teamNames: removedTeamIds.map((id) =>
                        allTeams.find((team) => team.id === id)?.name ?? `Team #${id}`
                    ),
                });
                if (!confirmed || sprintChangeRequest.current !== requestId) return;
            }

            setSelectedSprintId(sprintId);
            setAvailableTeams(teams);
            setTeamsError("");
            setSelectedTeamIds((current) =>
                current.filter((id) => !removedTeamIds.includes(id))
            );
        } catch (error) {
            if (sprintChangeRequest.current !== requestId) return;
            setSprintChangeError(
                error instanceof Error ? error.message : "Unable to load teams."
            );
        } finally {
            if (sprintChangeRequest.current === requestId) setIsChangingSprint(false);
        }
    };

    useEffect(() => {
        if (ticketType !== "BUG") return;

        let isMounted = true;
        setIsLoadingVersions(true);
        void getProductVersions()
            .then((versions) => {
                if (isMounted) setProductVersions(versions);
            })
            .catch(() => {
                if (isMounted) setProductVersions([]);
            })
            .finally(() => {
                if (isMounted) setIsLoadingVersions(false);
            });

        return () => {
            isMounted = false;
        };
    }, [ticketType]);

    // A bug always has a version. A ticket that is changed to a bug gets the
    // active one, like a new bug.
    const foundInVersion = foundIn || String(
        ticket?.found_in
            ?? productVersions.find((version) => version.isCurrent)?.id
            ?? ""
    );

    // 3. Parent ticket filtering
    const showParentField = ticketType !== "EPIC";

    const allowedParentTypes: TicketType[] =
        ticketType === "STORY"
            ? ["EPIC"]
            : ticketType === "TASK" || ticketType === "BUG"
                ? ["EPIC", "STORY"]
                : [];

    const availableParentTickets: ParentTicketOption[] = tickets
        .filter(
            (availableTicket) =>
                availableTicket.id !== ticket?.id &&
                allowedParentTypes.includes(availableTicket.type)
        )
        .map(({ id, type, title: parentTitle }) => ({
            id,
            type,
            title: parentTitle,
        }));
    if (
        ticket?.parent !== null &&
        ticket?.parent !== undefined &&
        !availableParentTickets.some(
            (parentTicket) => parentTicket.id === ticket.parent
        )
    ) {
        availableParentTickets.push({
            id: ticket.parent,
            type: ticket.parentType ?? null,
            title: ticket.parentTitle ?? `Ticket #${ticket.parent}`,
        });
    }
    const hasAdditionalFields =
        additionalFields !== null &&
        additionalFields !== undefined &&
        additionalFields !== false;

    // 4. Handle ticket type changes
    const handleTicketTypeChange = (newType: TicketType) => {
        setTicketType(newType);
        if (newType !== "BUG") setFoundIn("");

        const selectedParent = availableParentTickets.find(
            (availableTicket) =>
                availableTicket.id === Number(parent)
        );

        const allowedTypes: TicketType[] =
            newType === "STORY"
                ? ["EPIC"]
                : newType === "TASK" || newType === "BUG"
                    ? ["EPIC", "STORY"]
                    : [];

        if (
            newType === "EPIC" ||
            (parent &&
                (!selectedParent ||
                    (selectedParent.type !== null &&
                        !allowedTypes.includes(selectedParent.type))))
        ) {
            setParent("");
        }
    };

    // 5. Validate the form
    const validateForm = (): boolean => {
        const newErrors: TicketFormErrors = {};

        if (!title.trim()) {
            newErrors.title = "Title is required.";
        }

        if (showPriority && !priorityLevel) {
            newErrors.priorityLevel = priorityRequiredMessage;
        }

        const hasEstimate = estimatePoints.trim() !== "";
        const estimate = Number(estimatePoints);
        if (
            (estimateRequired && !hasEstimate) ||
            (hasEstimate && (!Number.isInteger(estimate) || estimate <= 0))
        ) {
            newErrors.estimatePoints =
                "Estimate must be a positive whole number.";
        }

        setErrors(newErrors);

        return Object.keys(newErrors).length === 0;
    };

    const handleClose = () => {
        initializedTicketId.current = null;
        setTicketType("STORY");
        setPriorityLevel("");
        setTitle("");
        setDescription("");
        setEstimatePoints("");
        setStatus("");
        setStatusError("");
        setParent("");
        setErrors({});
        setIsSubmitting(false);
        setApiError("");
        sprintChangeRequest.current += 1;
        setIsChangingSprint(false);
        setSprintChangeError("");
        setSelectedSprintId(null);
        setSelectedTeamIds([]);
        onClose();
    };

    // 6. Submit updated ticket
    const handleSubmit = async (
        event: FormEvent<HTMLFormElement>
    ) => {
        event.preventDefault();

        if (!ticket || !validateForm() || additionalValidationError) {
            return;
        }

        if (
            editableStatus &&
            !statusOptions?.some((option) => option.value === status)
        ) {
            setStatusError("Select a valid status.");
            return;
        }

        const estimateValue =
            estimatePoints.trim() === "" ? null : Number(estimatePoints);
        const payload: EditTicketFormPayload = {
            type: ticketType,
            title: title.trim(),
            description: description.trim(),
            estimate_points: estimateValue,
            parent: parent ? Number(parent) : null,
            teams: selectedTeamIds,
            ...(showSprint && selectedSprintId !== ticketSprint
                ? { sprint: selectedSprintId }
                : {}),
            ...(showPriority && priorityLevel
                ? { priority_level: priorityLevel }
                : {}),
            ...(editableStatus ? { status } : {}),
            ...(ticketType === "BUG" && foundInVersion
                ? { found_in: Number(foundInVersion) }
                : {}),
        };

        try {
            setIsSubmitting(true);
            setApiError("");

            const newSprintId = showSprint ? selectedSprintId : ticketSprint;
            const teamsChanged =
                selectedTeamIds.length !== ticket.teams.length ||
                selectedTeamIds.some((id) => !ticket.teams.includes(id));
            if (newSprintId !== ticketSprint || teamsChanged) {
                const confirmed = await confirmRemoval({
                    title: "Remove assignees?",
                    confirmLabel: "Save Changes",
                    assigneeNames: await getRemovedAssigneeNames(
                        ticket.assignees ?? [],
                        selectedTeamIds,
                        newSprintId
                    ),
                });
                if (!confirmed) return;
            }

            if (onSave) {
                await onSave(ticket.id, payload);
            } else {
                const updatePayload: UpdateTicketPayload = {
                    type: payload.type,
                    title: payload.title,
                    description: payload.description,
                    estimate_points: payload.estimate_points,
                    parent: payload.parent,
                    teams: payload.teams,
                    ...(payload.sprint !== undefined
                        ? { sprint: payload.sprint }
                        : {}),
                    ...(payload.priority_level
                        ? { priority_level: payload.priority_level }
                        : {}),
                    ...(editableStatus && payload.status
                        ? { status: payload.status }
                        : {}),
                    ...(payload.found_in !== undefined
                        ? { found_in: payload.found_in }
                        : {}),
                };
                const updatedTicket = await updateTicket(ticket.id, updatePayload);
                onSuccess?.(updatedTicket);
            }
            handleClose();
        } catch (error) {
            setApiError(
                error instanceof Error
                    ? error.message
                    : "Unable to update the ticket."
            );
        } finally {
            setIsSubmitting(false);
        }
    };

    const sprintMessage = sprintsError || sprintChangeError;

    // 7. Render Edit Ticket form
    return (
        <>
        <Modal
            isOpen={ticket !== null}
            onClose={handleClose}
            labelledBy="edit-ticket-title"
            fixedLayout
            showCloseButton={false}
        >
            {ticket && (
                <form
                    className={`${styles.container} ${modalStyles.content}`}
                    onSubmit={handleSubmit}
                >
                    <header className={modalStyles.header}>
                        <div className="form-title">
                            <h2 id="edit-ticket-title"> Edit Ticket </h2>
                            <p className="form-description">
                                Modify the chosen ticket's details.
                            </p>
                        </div>
                    </header>

                    <div className={`${styles.formBody} ${modalStyles.scrollArea}`}>
                        <div className={styles.formGrid}>

                            {/* Title */}
                            <div className={`${styles.formGroup} ${styles.fullWidth}`}>
                                <label htmlFor="edit-title">
                                    Title <span>*</span>
                                </label>

                                <textarea
                                    id="edit-title"
                                    ref={titleTextarea}
                                    className={styles.titleTextarea}
                                    value={title}
                                    onChange={(event) => {
                                        setTitle(event.target.value);
                                        event.currentTarget.style.height =
                                            "auto";
                                        event.currentTarget.style.height =
                                            `${event.currentTarget.scrollHeight}px`;
                                    }}
                                    rows={2}
                                    placeholder="Enter ticket title"
                                />

                                {errors.title && (
                                    <span className={styles.error}>
                                        {errors.title}
                                    </span>
                                )}
                            </div>

                            {/* Ticket Type */}
                            <div className={`${styles.formGroup} ${ticketType === "BUG" ? "" : styles.fullWidth}`}>
                                <label htmlFor="edit-type">
                                    Type <span>*</span>
                                </label>

                                <select
                                    id="edit-type"
                                    value={ticketType}
                                    onChange={(e) =>
                                        handleTicketTypeChange(
                                            e.target.value as TicketType
                                        )
                                    }
                                >
                                    <option value="EPIC">Epic</option>
                                    <option value="STORY">Story</option>
                                    <option value="TASK">Task</option>
                                    <option value="BUG">Bug</option>
                                </select>
                            </div>

                            {ticketType === "BUG" && (
                                <div className={styles.formGroup}>
                                    <label htmlFor="edit-found-in">
                                        Found in Version
                                    </label>
                                    <select
                                        id="edit-found-in"
                                        value={foundInVersion}
                                        onChange={(event) =>
                                            setFoundIn(event.target.value)
                                        }
                                        disabled={isLoadingVersions}
                                        hidden={isLoadingVersions && productVersions.length === 0}
                                    >
                                        {productVersions.length === 0 && (
                                            <option value="">Versions unavailable</option>
                                        )}
                                        {productVersions.map((version) => (
                                            <option key={version.id} value={version.id}>
                                                {version.name}{version.isCurrent ? " (Active)" : ""}
                                            </option>
                                        ))}
                                    </select>
                                    {isLoadingVersions && productVersions.length === 0 && (
                                        <div style={{ minHeight: 43, display: "flex", alignItems: "center" }}>
                                            <LoadingSpinner label="Loading versions..." />
                                        </div>
                                    )}
                                </div>
                            )}

                            {showPriority && (
                                <div className={styles.formGroup}>
                                    <label htmlFor="edit-priority-level">
                                        Priority <span aria-hidden="true">*</span>
                                    </label>

                                    <select
                                        id="edit-priority-level"
                                        aria-label="Priority"
                                        value={priorityLevel}
                                        onChange={(e) =>
                                            setPriorityLevel(
                                                e.target.value as PriorityLevel | ""
                                            )
                                        }
                                        aria-invalid={!!errors.priorityLevel}
                                        aria-describedby={
                                            errors.priorityLevel
                                                ? "edit-priority-level-error"
                                                : undefined
                                        }
                                    >
                                        <option value="">Select priority</option>
                                        <option value="HIGH">High</option>
                                        <option value="MEDIUM">Medium</option>
                                        <option value="LOW">Low</option>
                                    </select>

                                    {errors.priorityLevel && (
                                        <span
                                            id="edit-priority-level-error"
                                            className={styles.error}
                                            role="alert"
                                        >
                                            {errors.priorityLevel}
                                        </span>
                                    )}
                                </div>
                            )}

                            {/* Estimate Points */}
                            <div className={`${styles.formGroup} ${showPriority ? "" : styles.fullWidth}`}>
                                <label htmlFor="edit-estimate">
                                    Estimate Points
                                    {estimateRequired && <span> *</span>}
                                </label>

                                <input
                                    id="edit-estimate"
                                    type="number"
                                    min="1"
                                    step="1"
                                    value={estimatePoints}
                                    onChange={(e) =>
                                        setEstimatePoints(e.target.value)
                                    }
                                    placeholder="e.g. 5"
                                />

                                {errors.estimatePoints && (
                                    <span className={styles.error}>
                                        {errors.estimatePoints}
                                    </span>
                                )}
                            </div>

                            {showStatus && (
                                <div
                                    className={`${styles.formGroup} ${styles.statusField} ${styles.fullWidth}`}
                                    title="Editable only in Team Boards"
                                >
                                    <label htmlFor="edit-status">Status</label>
                                    {editableStatus ? (
                                        <>
                                            <select
                                                id="edit-status"
                                                value={status}
                                                onChange={(event) => {
                                                    setStatus(event.target.value);
                                                    setStatusError("");
                                                }}
                                                aria-invalid={!!statusError}
                                                aria-describedby={
                                                    statusError
                                                        ? "edit-status-error"
                                                        : undefined
                                                }
                                                required
                                            >
                                                {statusOptions?.map((option) => (
                                                    <option
                                                        key={option.value}
                                                        value={option.value}
                                                    >
                                                        {option.label}
                                                    </option>
                                                ))}
                                            </select>
                                            {statusError && (
                                                <span
                                                    id="edit-status-error"
                                                    className={styles.error}
                                                    role="alert"
                                                >
                                                    {statusError}
                                                </span>
                                            )}
                                        </>
                                    ) : (
                                        <input
                                            id="edit-status"
                                            type="text"
                                            value={getStatusLabel(ticket.status)}
                                            disabled
                                        />
                                    )}
                                </div>
                            )}

                            {/* Parent Ticket */}
                            {showParentField && (
                                <div className={`${styles.formGroup} ${styles.fullWidth}`}>
                                    <label htmlFor="edit-parent">
                                        Parent
                                    </label>

                                    <select
                                        id="edit-parent"
                                        value={parent}
                                        onChange={(e) =>
                                            setParent(e.target.value)
                                        }
                                    >
                                        <option value="">
                                            No parent selected
                                        </option>

                                        {availableParentTickets.map((parentTicket) => {
                                            const prefix = parentTicket.type
                                                ? `(#${parentTicket.id} - ${formatLabel(parentTicket.type)}) `
                                                : `(#${parentTicket.id}) `;
                                            const fullLabel = `${prefix}${parentTicket.title}`;
                                            const titleLimit =
                                                MAX_PARENT_OPTION_CHARACTERS -
                                                Array.from(prefix).length -
                                                3;

                                            return (
                                                <option
                                                    key={parentTicket.id}
                                                    value={parentTicket.id}
                                                    title={fullLabel}
                                                    aria-label={fullLabel}
                                                >
                                                    {prefix}
                                                    {truncateBacklogTitle(parentTicket.title, titleLimit)}
                                                </option>
                                            );
                                        })}
                                    </select>
                                </div>
                            )}

                            {/* Description */}
                            <details className={`${styles.accordion} ${styles.fullWidth}`} open>
                                <summary>
                                    Description
                                    <ChevronDownIcon size={16} />
                                </summary>

                                <textarea
                                    aria-label="Description"
                                    value={description}
                                    onChange={(e) =>
                                        setDescription(e.target.value)
                                    }
                                    placeholder="Describe the ticket..."
                                    rows={7}
                                />
                            </details>

                            {/* Sprint: where the ticket is assigned */}
                            {(showSprint || showTeams || hasAdditionalFields) && (
                                <details className={`${styles.accordion} ${styles.fullWidth}`} open>
                                    <summary>
                                        Sprint
                                        <ChevronDownIcon size={16} />
                                    </summary>
                                    <div className={styles.accordionFields}>
                                        {/* Assigned Sprint */}
                                        {showSprint && (
                                            <div className={styles.formGroup}>
                                                <label htmlFor="edit-sprint">Assigned Sprint</label>
                                                <SprintSelect<number | null>
                                                    id="edit-sprint"
                                                    label="Assigned Sprint"
                                                    sprints={isSprintLocked ? sprints : selectableSprints}
                                                    value={selectedSprintId}
                                                    placeholder={
                                                        selectedSprintId === null
                                                            ? "No sprint"
                                                            : `Sprint #${selectedSprintId}`
                                                    }
                                                    emptyOptionLabel="No sprint"
                                                    disabled={
                                                        isLoadingSprints
                                                        || !!sprintsError
                                                        || isSprintLocked
                                                        || isLoadingTeams
                                                        || isChangingSprint
                                                    }
                                                    fullWidth
                                                    describedBy={
                                                        sprintMessage || isSprintLocked
                                                            ? "edit-sprint-message"
                                                            : undefined
                                                    }
                                                    onChange={(sprintId) => void handleSprintChange(sprintId)}
                                                />
                                                {sprintMessage ? (
                                                    <p
                                                        id="edit-sprint-message"
                                                        role="alert"
                                                        className={styles.error}
                                                    >
                                                        {sprintMessage}
                                                    </p>
                                                ) : isSprintLocked && (
                                                    <p id="edit-sprint-message" className={styles.fieldHint}>
                                                        This sprint has finished, so the ticket can't be moved.
                                                    </p>
                                                )}
                                            </div>
                                        )}

                                        {/* Assigned Teams - Multiple Team Selection */}
                                        {showTeams && (
                                            <div className={styles.formGroup}>
                                                <label>Assigned Teams</label>

                                                {isLoadingTeams ? (
                                                    <div className={styles.teamList} style={{ minHeight: 62, alignItems: "center", justifyContent: "center" }}>
                                                        <LoadingSpinner label="Loading teams..." />
                                                    </div>
                                                ) : teamsError ? (
                                                    <p role="alert" className={styles.error}>
                                                        {teamsError}
                                                    </p>
                                                ) : availableTeams.length === 0 ? (
                                                    <p className={styles.noTeams}>
                                                        No teams available.
                                                    </p>
                                                ) : (
                                                    <div className={styles.teamList}>
                                                        {availableTeams.map((team) => {
                                                            const isSelected = selectedTeamIds.includes(team.id);

                                                            // An inactive team can remain assigned,
                                                            // but cannot be newly selected.
                                                            // While the sprint changes, the teams shown are
                                                            // still those of the old one.
                                                            const isDisabled = isChangingSprint
                                                                || (!team.is_active && !isSelected);

                                                            return (
                                                                <label
                                                                    key={team.id}
                                                                    className={styles.teamBadge}
                                                                >
                                                                    <input
                                                                        type="checkbox"
                                                                        checked={isSelected}
                                                                        disabled={isDisabled}
                                                                        aria-label={
                                                                            truncateTeamNames
                                                                                ? `${team.name}${!team.is_active ? " (Inactive)" : ""}`
                                                                                : undefined
                                                                        }
                                                                        onChange={(e) => {
                                                                            setSelectedTeamIds((currentTeams) =>
                                                                                e.target.checked
                                                                                    ? [...currentTeams, team.id]
                                                                                    : currentTeams.filter(
                                                                                        (id) => id !== team.id
                                                                                    )
                                                                            );
                                                                        }}
                                                                    />

                                                                    <span
                                                                        title={truncateTeamNames ? team.name : undefined}
                                                                        aria-label={truncateTeamNames ? team.name : undefined}
                                                                    >
                                                                        {truncateTeamNames
                                                                            ? truncateBacklogTitle(team.name, 40)
                                                                            : team.name}
                                                                    </span>

                                                                    {!team.is_active && (
                                                                        <span>(Inactive)</span>
                                                                    )}
                                                                </label>
                                                            );
                                                        })}
                                                    </div>
                                                )}
                                            </div>
                                        )}

                                        {additionalFields}
                                    </div>
                                </details>
                            )}
                        </div>

                        {/* API Error */}
                        {(apiError || additionalValidationError) && (
                            <div className={styles.apiError} role="alert">
                                {apiError || additionalValidationError}
                            </div>
                        )}
                    </div>

                        {/* Form Actions */}
                        <footer className={`${styles.ticketFooter} ${modalStyles.footer}`}>
                            <Button
                                variant="secondary"
                                type="button"
                                onClick={handleClose}
                            >
                                Cancel
                            </Button>

                            <Button
                                type="submit"
                                disabled={
                                    isSubmitting
                                    || isChangingSprint
                                    || !!additionalValidationError
                                }
                            >
                                {submitLabel}
                            </Button>
                        </footer>
                </form>
            )}
        </Modal>
        {removalWarning}
        </>
    );
}
