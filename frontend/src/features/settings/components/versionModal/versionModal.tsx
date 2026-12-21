import { useEffect, useState, type FormEvent } from "react";

import Button from "../../../../components/button/Button";
import Modal from "../../../../components/modal/Modal";
import type { ProductVersion, ProductVersionInput } from "../../settingsTypes";
import styles from "./versionModal.module.css";

interface VersionModalProps {
    mode: "create" | "edit" | "view";
    isOpen: boolean;
    version: ProductVersion | null;
    onClose: () => void;
    onSave: (input: ProductVersionInput) => Promise<void>;
    onEdit: () => void;
}

type FieldErrors = Partial<Record<"name" | "startDate" | "endDate" | "description", string>>;

function formatDate(date: string) {
    const [year, month, day] = date.split("-");
    return year && month && day ? `${day}/${month}/${year}` : date;
}

export default function VersionModal({
    mode,
    isOpen,
    version,
    onClose,
    onSave,
    onEdit,
}: VersionModalProps) {
    const [name, setName] = useState("");
    const [startDate, setStartDate] = useState("");
    const [endDate, setEndDate] = useState("");
    const [description, setDescription] = useState("");
    const [isActive, setIsActive] = useState(false);
    const [errors, setErrors] = useState<FieldErrors>({});
    const [actionError, setActionError] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);

    useEffect(() => {
        if (!isOpen) return;
        setName(version?.name ?? "");
        setStartDate(version?.startDate ?? "");
        setEndDate(version?.endDate ?? "");
        setDescription(version?.description ?? "");
        setIsActive(version?.status === "active");
        setErrors({});
        setActionError("");
    }, [isOpen, mode, version]);

    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (isSubmitting) return;

        const nextErrors: FieldErrors = {};
        if (!name.trim()) nextErrors.name = "Name is required.";
        if (!startDate) nextErrors.startDate = "Start date is required.";
        if (!endDate) nextErrors.endDate = "End date is required.";
        if (startDate && endDate && endDate < startDate) {
            nextErrors.endDate = "End date must be on or after the start date.";
        }
        setErrors(nextErrors);
        if (Object.keys(nextErrors).length > 0) return;

        setIsSubmitting(true);
        setActionError("");
        try {
            await onSave({
                name: name.trim(),
                startDate,
                endDate,
                description: description.trim(),
                isActive,
            });
        } catch (error) {
            setActionError(error instanceof Error ? error.message : "Failed to save product version.");
        } finally {
            setIsSubmitting(false);
        }
    };

    const title = mode === "create"
        ? "Create Version"
        : mode === "edit"
            ? "Edit Version"
            : "View Version";
    const titleId = `version-modal-title-${mode}`;
    const isReadOnly = mode === "view";

    return (
        <Modal isOpen={isOpen} onClose={onClose} labelledBy={titleId}>
            <div className={styles.container}>
                <div className={styles.header}>
                    <h2 id={titleId}>{title}</h2>
                    {isReadOnly && (
                        <span className={`${styles.statusBadge} ${isActive ? styles.active : ""}`}>
                            {isActive ? "Active" : "Inactive"}
                        </span>
                    )}
                </div>

                {isReadOnly ? (
                    <div className={styles.viewBody}>
                        <div className={styles.field}>
                            <span>Name</span>
                            <strong>{name}</strong>
                        </div>
                        <div className={styles.dateGrid}>
                            <div className={styles.field}>
                                <span>Start date</span>
                                <strong>{formatDate(startDate)}</strong>
                            </div>
                            <div className={styles.field}>
                                <span>End date</span>
                                <strong>{formatDate(endDate)}</strong>
                            </div>
                        </div>
                        <div className={styles.field}>
                            <span>Description</span>
                            <p>{description || "No description"}</p>
                        </div>
                        <div className={styles.footer}>
                            <Button type="button" variant="secondary" onClick={onClose}>
                                Close
                            </Button>
                            <Button type="button" onClick={onEdit}>
                                Edit Version
                            </Button>
                        </div>
                    </div>
                ) : (
                    <form noValidate onSubmit={handleSubmit}>
                        <div className={styles.formBody}>
                            <label className={styles.checkboxField}>
                                <input
                                    type="checkbox"
                                    checked={isActive}
                                    onChange={(event) => setIsActive(event.target.checked)}
                                />
                                <span>set as active</span>
                            </label>

                            <div className={styles.field}>
                                <label htmlFor="version-name">Name</label>
                                <input
                                    id="version-name"
                                    type="text"
                                    value={name}
                                    maxLength={80}
                                    onChange={(event) => setName(event.target.value)}
                                    aria-invalid={Boolean(errors.name)}
                                />
                                {errors.name && <small className={styles.error}>{errors.name}</small>}
                            </div>

                            <div className={styles.dateGrid}>
                                <div className={styles.field}>
                                    <label htmlFor="version-start-date">Start date</label>
                                    <input
                                        id="version-start-date"
                                        type="date"
                                        value={startDate}
                                        onChange={(event) => setStartDate(event.target.value)}
                                        aria-invalid={Boolean(errors.startDate)}
                                    />
                                    {errors.startDate && <small className={styles.error}>{errors.startDate}</small>}
                                </div>
                                <div className={styles.field}>
                                    <label htmlFor="version-end-date">End date</label>
                                    <input
                                        id="version-end-date"
                                        type="date"
                                        value={endDate}
                                        onChange={(event) => setEndDate(event.target.value)}
                                        aria-invalid={Boolean(errors.endDate)}
                                    />
                                    {errors.endDate && <small className={styles.error}>{errors.endDate}</small>}
                                </div>
                            </div>

                            <div className={styles.field}>
                                <label htmlFor="version-description">Description</label>
                                <textarea
                                    id="version-description"
                                    value={description}
                                    maxLength={500}
                                    onChange={(event) => setDescription(event.target.value)}
                                />
                            </div>

                            {actionError && <small className={styles.error} role="alert">{actionError}</small>}
                        </div>

                        <div className={styles.footer}>
                            <Button type="button" variant="secondary" onClick={onClose} disabled={isSubmitting}>
                                Cancel
                            </Button>
                            <Button type="submit" disabled={isSubmitting}>
                                {isSubmitting ? "Saving..." : "Save"}
                            </Button>
                        </div>
                    </form>
                )}
            </div>
        </Modal>
    );
}
