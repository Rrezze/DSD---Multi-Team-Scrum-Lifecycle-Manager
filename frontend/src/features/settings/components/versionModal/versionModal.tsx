import { useLayoutEffect, useState, type FormEvent } from "react";

import Button from "../../../../components/button/Button";
import Modal from "../../../../components/modal/Modal";
import modalStyles from "../../../../components/modal/Modal.module.css";
import ServerError from "../../../../components/serverError/serverError";
import type { ProductVersion, ProductVersionInput } from "../../settingsTypes";
import styles from "./versionModal.module.css";

interface VersionModalProps {
    mode: "create" | "edit" | "view";
    isOpen: boolean;
    version: ProductVersion | null;
    onClose: () => void;
    onSave: (input: ProductVersionInput) => Promise<void>;
    error: string;
    onError: (message: string) => void;
    onEdit?: () => void;
}

type FieldErrors = Partial<Record<"name" | "startDate" | "releaseDate", string>>;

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
    error,
    onError,
    onEdit,
}: VersionModalProps) {
    const [name, setName] = useState("");
    const [startDate, setStartDate] = useState("");
    const [releaseDate, setReleaseDate] = useState("");
    const [description, setDescription] = useState("");
    const [isCurrent, setIsCurrent] = useState(false);
    const [errors, setErrors] = useState<FieldErrors>({});
    const [isSubmitting, setIsSubmitting] = useState(false);

    useLayoutEffect(() => {
        if (!isOpen) return;
        setName(version?.name ?? "");
        setStartDate(version?.startDate ?? "");
        setReleaseDate(version?.releaseDate ?? "");
        setDescription(version?.description ?? "");
        setIsCurrent(version?.isCurrent ?? false);
        setErrors({});
    }, [isOpen, mode, version]);

    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (isSubmitting) return;
        onError("");

        const nextErrors: FieldErrors = {};
        if (!name.trim()) nextErrors.name = "Name is required.";
        if (!startDate) nextErrors.startDate = "Start date is required.";
        if (startDate && releaseDate && releaseDate < startDate) {
            nextErrors.releaseDate = "Release date must be on or after the start date.";
        }
        setErrors(nextErrors);
        if (Object.keys(nextErrors).length > 0) return;

        setIsSubmitting(true);
        try {
            await onSave({
                name: name.trim(),
                description,
                startDate,
                releaseDate,
                isCurrent,
            });
        } catch (saveError) {
            onError(
                saveError instanceof Error
                    ? saveError.message
                    : "Failed to save product version."
            );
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
    const isCurrentLocked = mode === "edit" && version?.isCurrent === true;
    const modalHeader = (
        <header className={`${modalStyles.header} ${styles.header}`}>
            <h2 id={titleId}>{title}</h2>
            {isReadOnly && (
                <span className={`${styles.statusBadge} ${isCurrent ? styles.active : ""}`}>
                    {isCurrent ? "Active" : "Inactive"}
                </span>
            )}
        </header>
    );

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            labelledBy={titleId}
            fixedLayout
            showCloseButton={false}
        >
            {isReadOnly ? (
                <div className={`${styles.container} ${modalStyles.content}`}>
                    {modalHeader}
                    <div className={`${styles.viewBody} ${modalStyles.scrollArea}`}>
                        <div className={styles.field}>
                            <span className={styles.fieldLabel}>Name</span>
                            <p className={styles.readOnlyValue}>{name}</p>
                        </div>
                        <div className={styles.dateGrid}>
                            <div className={styles.field}>
                                <span className={styles.fieldLabel}>Start date</span>
                                <p className={styles.readOnlyValue}>{formatDate(startDate)}</p>
                            </div>
                            <div className={styles.field}>
                                <span className={styles.fieldLabel}>Release date</span>
                                <p className={styles.readOnlyValue}>
                                    {releaseDate ? formatDate(releaseDate) : "Not set"}
                                </p>
                            </div>
                        </div>
                        <div className={styles.field}>
                            <span className={styles.fieldLabel}>Description</span>
                            <p className={`${styles.descriptionValue} ${!description ? styles.placeholder : ""}`}>
                                {description || "No description provided."}
                            </p>
                        </div>
                    </div>
                    {error && <ServerError message={error} />}
                    <footer className={modalStyles.footer}>
                        <Button type="button" variant="secondary" onClick={onClose}>
                            Close
                        </Button>
                        {onEdit && (
                            <Button type="button" onClick={onEdit}>
                                Edit Version
                            </Button>
                        )}
                    </footer>
                </div>
            ) : (
                <form
                    className={`${styles.container} ${modalStyles.content}`}
                    noValidate
                    onSubmit={handleSubmit}
                >
                    {modalHeader}
                    <div className={`${styles.formBody} ${modalStyles.scrollArea}`}>
                        <label className={styles.checkboxField}>
                            <input
                                type="checkbox"
                                checked={isCurrent}
                                disabled={isSubmitting || isCurrentLocked}
                                aria-describedby={isCurrentLocked ? "current-version-hint" : undefined}
                                onChange={(event) => setIsCurrent(event.target.checked)}
                                title={isCurrentLocked ? "Active versions cannot be set as inactive." : ""}
                            />
                            <span>set as current</span>
                        </label>
                        <div className={styles.field}>
                            <label htmlFor="version-name">
                                Name <span className={styles.required}>*</span>
                            </label>
                            <input
                                id="version-name"
                                type="text"
                                value={name}
                                required
                                maxLength={100}
                                onChange={(event) => setName(event.target.value)}
                                aria-invalid={Boolean(errors.name)}
                                aria-describedby={errors.name ? "version-name-error" : undefined}
                            />
                            {errors.name && (
                                <small id="version-name-error" className={styles.error}>
                                    {errors.name}
                                </small>
                            )}
                        </div>

                        <div className={styles.dateGrid}>
                            <div className={styles.field}>
                                <label htmlFor="version-start-date">
                                    Start date <span className={styles.required}>*</span>
                                </label>
                                <input
                                    id="version-start-date"
                                    type="date"
                                    value={startDate}
                                    required
                                    onChange={(event) => setStartDate(event.target.value)}
                                    aria-invalid={Boolean(errors.startDate)}
                                    aria-describedby={errors.startDate ? "version-start-date-error" : undefined}
                                />
                                {errors.startDate && (
                                    <small id="version-start-date-error" className={styles.error}>
                                        {errors.startDate}
                                    </small>
                                )}
                            </div>
                            <div className={styles.field}>
                                <label htmlFor="version-release-date">Release date</label>
                                <input
                                    id="version-release-date"
                                    type="date"
                                    value={releaseDate}
                                    disabled={!startDate || isSubmitting}
                                    min={startDate || undefined}
                                    onChange={(event) => setReleaseDate(event.target.value)}
                                    aria-invalid={Boolean(errors.releaseDate)}
                                    aria-describedby={errors.releaseDate ? "version-release-date-error" : undefined}
                                />
                                {errors.releaseDate && (
                                    <small id="version-release-date-error" className={styles.error}>
                                        {errors.releaseDate}
                                    </small>
                                )}
                            </div>
                        </div>

                        <div className={styles.field}>
                            <label htmlFor="version-description">Description</label>
                            <textarea
                                id="version-description"
                                value={description}
                                onChange={(event) => setDescription(event.target.value)}
                                rows={4}
                            />
                        </div>

                    </div>
                    {error && <ServerError message={error} />}
                    <footer className={modalStyles.footer}>
                        <Button type="button" variant="secondary" onClick={onClose} disabled={isSubmitting}>
                            Cancel
                        </Button>
                        <Button type="submit" disabled={isSubmitting}>
                            Save
                        </Button>
                    </footer>
                </form>
            )}
        </Modal>
    );
}
