import { useEffect, useRef, useState, type FormEvent } from "react";

import Button from "../../../../components/button/Button";
import LoadingSpinner from "../../../../components/loadingSpinner/loadingSpinner";
import Modal from "../../../../components/modal/Modal";
import modalStyles from "../../../../components/modal/Modal.module.css";
import Notification from "../../../../components/notification/notification";
import { createTicket } from "../../productBacklogApi";
import type {
    CreateTicketPayload,
    TicketFormErrors,
    TicketType,
    PriorityLevel,
    BacklogTicket,
} from "../../productBacklogTypes";
import {
    getAllowedParentTypes,
    PRIORITY_LEVEL_OPTIONS,
    TICKET_TYPE_OPTIONS,
} from "../../productBacklogUtils";
import styles from "./createTicket.module.css";
import { formatLabel } from "../../../../utils/stringUtils";
import { getProductVersions } from "../../../settings/settingsApi";
import type { ProductVersion } from "../../../settings/settingsTypes";

interface CreateTicketProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess: () => void;
    tickets: BacklogTicket[];
}

export default function CreateTicket({
    isOpen,
    onClose,
    onSuccess,
    tickets,
}: CreateTicketProps) {
    const [ticketType, setTicketType] = useState<TicketType>("STORY");
    const [priorityLevel, setPriorityLevel] = useState<PriorityLevel | "">("");
    const [title, setTitle] = useState("");
    const [description, setDescription] = useState("");
    const [estimatePoints, setEstimatePoints] = useState("");
    const [parent, setParent] = useState("");
    const [errors, setErrors] = useState<TicketFormErrors>({});
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [apiError, setApiError] = useState("");
    const [foundIn, setFoundIn] = useState("");
    const [productVersions, setProductVersions] = useState<ProductVersion[]>([]);
    const [isLoadingVersions, setIsLoadingVersions] = useState(false);
    const titleTextarea = useRef<HTMLTextAreaElement>(null);
    const estimateInput = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (!isOpen || ticketType !== "BUG") return;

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
    }, [isOpen, ticketType]);

    // Until another version is picked, a bug gets the active one.
    const foundInVersion = foundIn || String(
        productVersions.find((version) => version.isCurrent)?.id ?? ""
    );

    const resetForm = () => {
        setTicketType("STORY");
        setPriorityLevel("");
        setTitle("");
        setDescription("");
        setEstimatePoints("");
        setParent("");
        setFoundIn("");
        setErrors({});
        setApiError("");

        if (titleTextarea.current) {
            titleTextarea.current.style.height = "auto";
        }
    };

    const handleCloseModal = () => {
        if (isSubmitting) return;

        resetForm();
        onClose();
    };

    const validateForm = (): boolean => {
        const newErrors: TicketFormErrors = {};

        if (!title.trim()) {
            newErrors.title = "Title is required.";
        }

        if (!priorityLevel) {
            newErrors.priorityLevel = "Priority level is required.";
        }

        // The browser reports text in a number field as an empty value, only
        // badInput shows that something was typed.
        const estimateIsText = estimateInput.current?.validity.badInput;
        const estimate = Number(estimatePoints);

        if (
            estimateIsText ||
            (estimatePoints.trim() &&
                (!Number.isInteger(estimate) || estimate <= 0))
        ) {
            newErrors.estimatePoints =
                "Estimate must be a positive whole number.";
        }

        setErrors(newErrors);

        return Object.keys(newErrors).length === 0;
    };

    const handleSubmit = async (
        event: FormEvent<HTMLFormElement>
    ) => {
        event.preventDefault();
        setApiError("");

        if (!validateForm() || !priorityLevel) {
            return;
        }

        setIsSubmitting(true);

        try {
            const ticketData: CreateTicketPayload = {
                type: ticketType,
                title: title.trim(),
                description: description.trim(),
                parent: parent ? Number(parent) : null,
                ...(estimatePoints.trim()
                    ? { estimate_points: Number(estimatePoints) }
                    : {}),
                priority_level: priorityLevel as PriorityLevel,
                ...(ticketType === "BUG" && foundInVersion
                    ? { found_in: Number(foundInVersion) }
                    : {}),
            };

            await createTicket(ticketData);
            resetForm();
            onSuccess();
        } catch (error) {
            setApiError(
                error instanceof Error
                    ? error.message
                    : "Something went wrong while creating the ticket."
            );
        } finally {
            setIsSubmitting(false);
        }
    };

    const showParentField = ticketType !== "EPIC";
    const allowedParentTypes = getAllowedParentTypes(ticketType);

    // Filter the available parent tickets.
    const availableParentTickets = tickets.filter((ticket) =>
        allowedParentTypes.includes(ticket.type)
    );

    return (
        <Modal
            isOpen={isOpen}
            onClose={handleCloseModal}
            labelledBy="create-ticket-title"
            fixedLayout
            showCloseButton={false}
        >
            <form
                className={`${styles.container} ${modalStyles.content}`}
                noValidate
                onSubmit={handleSubmit}
            >
                <header className={modalStyles.header}>
                    <div className="form-title">
                        <h2 id="create-ticket-title">
                            Create new ticket
                        </h2>

                        <p className="form-description">
                            Add a new item to your product backlog.
                        </p>
                    </div>
                </header>

                <div className={modalStyles.scrollArea}>
                    <div className={styles.formGrid}>
                        <div className={`${styles.formGroup} ${styles.fullWidth}`}>
                            <label htmlFor="ticket-title">
                                Title <span>*</span>
                            </label>

                            <textarea
                                id="ticket-title"
                                ref={titleTextarea}
                                className={styles.titleTextarea}
                                rows={2}
                                placeholder="What needs to be done?"
                                value={title}
                                onChange={(event) => {
                                    setTitle(event.target.value);
                                    event.currentTarget.style.height = "auto";
                                    event.currentTarget.style.height = `${event.currentTarget.scrollHeight}px`;
                                }}
                                aria-invalid={!!errors.title}
                                aria-describedby={errors.title ? "title-error" : undefined}
                            />

                            {errors.title && (
                                <small
                                    id="title-error"
                                    className={styles.error}
                                >
                                    {errors.title}
                                </small>
                            )}
                        </div>

                        <div className={`${styles.formGroup} ${ticketType === "BUG" ? "" : styles.fullWidth}`}>
                            <label htmlFor="ticket-type">
                                Type <span>*</span>
                            </label>

                            <select
                                id="ticket-type"
                                value={ticketType}
                                onChange={(event) => {
                                    const newType = event.target.value as TicketType;

                                    setTicketType(newType);

                                    // Clear the selected parent if it is no longer valid.
                                    const selectedParent = tickets.find(
                                        (ticket) => ticket.id === Number(parent)
                                    );

                                    const allowedTypes = getAllowedParentTypes(newType);

                                    if (
                                        newType === "EPIC" ||
                                        (parent && (!selectedParent || !allowedTypes.includes(selectedParent.type)))
                                    ) {
                                        setParent("");
                                    }
                                }}
                            >
                                {TICKET_TYPE_OPTIONS.map((option) => (
                                    <option key={option.value} value={option.value}>
                                        {option.label}
                                    </option>
                                ))}
                            </select>
                        </div>

                        {ticketType === "BUG" && (
                            <div className={styles.formGroup}>
                                <label htmlFor="ticket-found-in">
                                    Found in Version
                                </label>
                                <select
                                    id="ticket-found-in"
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

                        <div className={styles.formGroup}>
                                <label htmlFor="ticket-priority-level">
                                    Priority <span>*</span>
                                </label>
                                <select
                                    id="ticket-priority-level"
                                    value={priorityLevel}
                                    required
                                    onChange={(event) =>
                                        setPriorityLevel(
                                            event.target.value as PriorityLevel | ""
                                        )
                                    }
                                    aria-invalid={!!errors.priorityLevel}
                                    aria-describedby={
                                        errors.priorityLevel
                                            ? "priority-level-error"
                                            : undefined
                                    }
                                >
                                    <option value="">Select priority</option>
                                    {PRIORITY_LEVEL_OPTIONS.map((option) => (
                                        <option key={option.value} value={option.value}>
                                            {option.label}
                                        </option>
                                    ))}
                                </select>
                                {errors.priorityLevel && (
                                    <small
                                        id="priority-level-error"
                                        className={styles.error}
                                    >
                                        {errors.priorityLevel}
                                    </small>
                                )}
                        </div>

                        <div className={styles.formGroup}>
                            <label htmlFor="ticket-estimate">
                                Estimate Points
                            </label>

                            <div className={styles.estimateWrapper}>
                                <input
                                    id="ticket-estimate"
                                    ref={estimateInput}
                                    type="number"
                                    min="1"
                                    step="1"
                                    placeholder="5"
                                    value={estimatePoints}
                                    onChange={(event) =>
                                        setEstimatePoints(event.target.value)
                                    }
                                    aria-invalid={!!errors.estimatePoints}
                                    aria-describedby={
                                        errors.estimatePoints
                                            ? "estimate-error"
                                            : undefined
                                    }
                                />
                                <span>pts</span>
                            </div>

                            {errors.estimatePoints && (
                                <small
                                    id="estimate-error"
                                    className={styles.error}
                                >
                                    {errors.estimatePoints}
                                </small>
                            )}
                        </div>

                        {showParentField && (
                            <div className={`${styles.formGroup} ${styles.fullWidth}`}>
                                <label htmlFor="ticket-parent">
                                    Parent
                                </label>

                                <select
                                    id="ticket-parent"
                                    value={parent}
                                    onChange={(event) => setParent(event.target.value)}
                                >
                                    <option value="">No parent selected</option>

                                    {availableParentTickets.map((ticket) => (
                                        <option key={ticket.id} value={ticket.id}>
                                            (#{ticket.id} - {formatLabel(ticket.type)}) {ticket.title}
                                        </option>
                                    ))}
                                </select>

                                <small>
                                    Select an existing ticket as the parent, if applicable.
                                </small>
                            </div>
                        )}

                        <div
                            className={`${styles.formGroup} ${styles.fullWidth}`}
                        >
                            <label htmlFor="ticket-description">
                                Description
                            </label>

                            <textarea
                                id="ticket-description"
                                rows={5}
                                placeholder="Describe the work, requirements and acceptance criteria..."
                                value={description}
                                onChange={(event) =>
                                    setDescription(event.target.value)
                                }
                            />
                        </div>
                    </div>
                    <Notification
                        type="error"
                        message={apiError}
                    />
                </div>

                <footer className={modalStyles.footer}>

                    <Button
                        type="button"
                        variant="secondary"
                        onClick={handleCloseModal}
                        disabled={isSubmitting}
                    >
                        Cancel
                    </Button>

                    <Button
                        type="submit"
                        disabled={isSubmitting}
                    >
                        Create ticket
                    </Button>
                </footer>
            </form>
        </Modal>
    );
}