
import {
    useEffect,
    useLayoutEffect,
    useRef,
    useState,
    type FormEvent,
    type ReactNode,
} from "react";

import Button from "../button/Button";
import Modal from "../modal/Modal";
import modalStyles from "../modal/Modal.module.css";

import { updateTicket } from "../../features/productBacklog/productBacklogApi";
import { truncateBacklogTitle } from "../../features/productBacklog/productBacklogUtils";
import { getTeams } from "../../features/teams/teamsApi";
import { getProductVersions } from "../../features/settings/settingsApi";
import type { ProductVersion } from "../../features/settings/settingsTypes";
import type {
    BacklogTicket,
    UpdateTicketPayload,
    TicketFormErrors,
    TicketType,
    PriorityLevel,
} from "../../features/productBacklog/productBacklogTypes";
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
    showTeams?: boolean;
    truncateTeamNames?: boolean;
    estimateRequired?: boolean;
    estimateLabel?: string;
    parentLabel?: string;
    priorityRequiredMessage?: string;
    submitLabel?: string;
    submittingLabel?: string;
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
    showTeams = true,
    truncateTeamNames = false,
    estimateRequired = true,
    estimateLabel,
    parentLabel = "Parent Ticket",
    priorityRequiredMessage = "Priority level is required.",
    submitLabel = "Save Changes",
    submittingLabel = "Saving...",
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
    const [selectedTeamIds, setSelectedTeamIds] = useState<number[]>([]);
    const [isLoadingTeams, setIsLoadingTeams] = useState(false);
    const [teamsError, setTeamsError] = useState("");
    const [foundIn, setFoundIn] = useState("");
    const [productVersions, setProductVersions] = useState<ProductVersion[]>([]);
    const [isLoadingVersions, setIsLoadingVersions] = useState(false);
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
    const ticketSprint = ticket?.sprint ?? null;
    // Fetch available teams when the Edit Ticket component loads.
    useEffect(() => {
        if (!showTeams) return;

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
    }, [showTeams, ticketSprint]);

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
            (hasEstimate &&
                (!Number.isInteger(estimate) ||
                    estimate < (estimateRequired ? 1 : 0)))
        ) {
            newErrors.estimatePoints = estimateRequired
                ? "Estimate must be a positive whole number."
                : "Estimate must be a non-negative whole number.";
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
            ...(showPriority && ticketType !== "BUG" && priorityLevel
                ? { priority_level: priorityLevel }
                : {}),
            ...(editableStatus ? { status } : {}),
            ...(ticketType === "BUG" && foundIn
                ? { found_in: Number(foundIn) }
                : {}),
        };

        try {
            setIsSubmitting(true);
            setApiError("");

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

    // 7. Render Edit Ticket form
    return (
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
                            <div className={`${styles.formGroup}`}>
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
                                    rows={1}
                                    placeholder="Enter ticket title"
                                />

                                {errors.title && (
                                    <span className={styles.error}>
                                        {errors.title}
                                    </span>
                                )}
                            </div>

                            {/* Ticket Type */}
                            <div className={styles.formGroup}>
                                <label htmlFor="edit-type">
                                    Ticket Type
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
                                        Found in version
                                    </label>
                                    <select
                                        id="edit-found-in"
                                        value={foundIn}
                                        onChange={(event) =>
                                            setFoundIn(event.target.value)
                                        }
                                        disabled={isLoadingVersions}
                                    >
                                        <option value="">
                                            {isLoadingVersions
                                                ? "Loading versions..."
                                                : "Select version"}
                                        </option>
                                        {productVersions.map((version) => (
                                            <option key={version.id} value={version.id}>
                                                {version.name}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            )}

                            {/* Description */}
                            <div className={`${styles.formGroup} ${styles.fullWidth}`}>
                                <label htmlFor="edit-description">
                                    Description
                                </label>

                                <textarea
                                    id="edit-description"
                                    value={description}
                                    onChange={(e) =>
                                        setDescription(e.target.value)
                                    }
                                    placeholder="Describe the ticket..."
                                    rows={4}
                                />
                            </div>

                            {showPriority && ticketType !== "BUG" && (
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
                            <div className={styles.formGroup}>
                                <label htmlFor="edit-estimate">
                                    {estimateLabel ?? "Estimate Points"}
                                    {estimateRequired && <span> *</span>}
                                </label>

                                <input
                                    id="edit-estimate"
                                    type="number"
                                    min={estimateRequired ? "1" : "0"}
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
                                    className={`${styles.formGroup} ${styles.statusField} ${
                                        !showParentField ? styles.fullWidth : ""
                                    }`}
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
                                            value={formatLabel(ticket.status.replace(/_/g, " "))}
                                            disabled
                                        />
                                    )}
                                </div>
                            )}

                            {/* Parent Ticket */}
                            {showParentField && (
                                <div
                                    className={`${styles.formGroup} ${
                                        hasAdditionalFields && !showStatus
                                            ? styles.fullWidth
                                            : ""
                                    }`}
                                >
                                    <label htmlFor="edit-parent">
                                        {parentLabel}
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

                            {/* Assigned Teams - Multiple Team Selection */}
                            {showTeams && (
                                <div className={`${styles.formGroup} ${styles.fullWidth}`}>
                                    <label>Assigned Teams</label>

                                    {isLoadingTeams ? null : teamsError ? (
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
                                                const isDisabled = !team.is_active && !isSelected;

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

                            {hasAdditionalFields && (
                                <div className={styles.additionalFields}>
                                    {additionalFields}
                                </div>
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
                                disabled={isSubmitting || !!additionalValidationError}
                            >
                                {isSubmitting
                                    ? submittingLabel
                                    : submitLabel}
                            </Button>
                        </footer>
                </form>
            )}
        </Modal>
    );
}
