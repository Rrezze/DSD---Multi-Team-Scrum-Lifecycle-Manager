import { useEffect, useRef, useState, type FormEvent } from "react";

import Button from "../../../../components/button/Button";
import Modal from "../../../../components/modal/Modal";
import modalStyles from "../../../../components/modal/Modal.module.css";
import type { SprintDraft, SprintPayload } from "../../sprintPlanningTypes";
import {
    addCalendarDays,
    formatSprintDate,
    getSprintDurationDays,
    getTodayDateInputValue,
} from "../../sprintPlanningUtils";
import styles from "./sprintForm.module.css";

interface SprintFormProps {
    isOpen: boolean;
    sprint: SprintDraft | null;
    sprints: SprintDraft[];
    onClose: () => void;
    onSubmit: (payload: SprintPayload) => Promise<void>;
}

const durationOptions = [7, 14, 21, 28];

function getDefaultStartDate(sprints: SprintDraft[]): string {
    const today = getTodayDateInputValue();
    const latestEndDate = sprints.reduce(
        (latest, sprint) => sprint.endDate > latest ? sprint.endDate : latest,
        ""
    );
    if (!latestEndDate) return today;
    const dayAfterLastSprint = addCalendarDays(latestEndDate, 1);
    return dayAfterLastSprint > today ? dayAfterLastSprint : today;
}

export default function SprintForm({
    isOpen,
    sprint,
    sprints,
    onClose,
    onSubmit,
}: SprintFormProps) {
    const initialDuration = sprint ? getSprintDurationDays(sprint) : 14;
    const [name, setName] = useState(sprint?.name ?? "");
    const [startDate, setStartDate] = useState(
        sprint?.startDate ?? getDefaultStartDate(sprints)
    );
    const [duration, setDuration] = useState(
        durationOptions.includes(initialDuration) ? String(initialDuration) : "custom"
    );
    const [customDuration, setCustomDuration] = useState(
        durationOptions.includes(initialDuration) ? 14 : initialDuration
    );
    const [goal, setGoal] = useState(sprint?.goal ?? "");
    const [error, setError] = useState("");
    const [isSaving, setIsSaving] = useState(false);
    const [isDurationOpen, setIsDurationOpen] = useState(false);
    const durationPickerRef = useRef<HTMLDivElement>(null);

    const durationDays = duration === "custom" ? customDuration : Number(duration);
    const endDate = startDate && Number.isInteger(durationDays) && durationDays > 0
        ? addCalendarDays(startDate, durationDays - 1)
        : "";
    const today = getTodayDateInputValue();
    const isActiveSprint = sprint !== null && sprint.status === "Active";

    useEffect(() => {
        const handlePointerDown = (event: MouseEvent) => {
            if (!durationPickerRef.current?.contains(event.target as Node)) {
                setIsDurationOpen(false);
            }
        };
        document.addEventListener("mousedown", handlePointerDown);
        return () => document.removeEventListener("mousedown", handlePointerDown);
    }, []);

    useEffect(() => {
        if (!isOpen) return;

        const resetDuration = sprint ? getSprintDurationDays(sprint) : 14;
        setName(sprint?.name ?? "");
        setStartDate(sprint?.startDate ?? getDefaultStartDate(sprints));
        setDuration(durationOptions.includes(resetDuration) ? String(resetDuration) : "custom");
        setCustomDuration(durationOptions.includes(resetDuration) ? 14 : resetDuration);
        setGoal(sprint?.goal ?? "");
        setError("");
        setIsSaving(false);
        setIsDurationOpen(false);
    }, [isOpen, sprint, sprints]);

    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setError("");

        const trimmedName = name.trim();
        if (!trimmedName) {
            setError("Enter a sprint name.");
            return;
        }
        if (trimmedName.length > 100) {
            setError("Sprint names must be 100 characters or fewer.");
            return;
        }
        if (!startDate || !endDate) {
            setError("Choose a start date and a valid sprint duration.");
            return;
        }
        if (endDate < startDate) {
            setError("End date must be on or after the start date.");
            return;
        }
        if (durationDays < 1 || durationDays > 365) {
            setError("Sprint duration must be between 1 and 365 days.");
            return;
        }
        const startDateChanged = !sprint || startDate !== sprint.startDate;
        if (startDateChanged && startDate < today) {
            setError("Start date must be today or later.");
            return;
        }

        const overlaps = sprints.some((existing) =>
            existing.id !== sprint?.id
            && startDate <= existing.endDate
            && endDate >= existing.startDate
        );
        if (overlaps) {
            setError("This sprint overlaps with another sprint. Choose different dates.");
            return;
        }

        setIsSaving(true);
        try {
            await onSubmit({
                name: trimmedName,
                start_date: startDate,
                end_date: endDate,
                goal: goal.trim(),
            });
            onClose();
        } catch (submitError) {
            setError(
                submitError instanceof Error
                    ? submitError.message
                    : "Unable to save the sprint."
            );
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            labelledBy="sprint-form-title"
            fixedLayout
            showCloseButton={false}
        >
            <form
                className={`${styles.form} ${modalStyles.content}`}
                onSubmit={(event) => void handleSubmit(event)}
            >
                <header className={modalStyles.header}>
                    <div className="form-title">
                        <h2 id="sprint-form-title">
                            {sprint ? "Edit sprint" : "Create sprint"}
                        </h2>
                        <p className="form-description">
                            Set the sprint dates and goal for all teams.
                        </p>
                    </div>
                </header>

                <div className={`${styles.formFields} ${modalStyles.scrollArea}`}>
                <label className={styles.field}>
                    <span>Sprint name <span className={styles.required}>*</span></span>
                    <input
                        autoFocus
                        maxLength={100}
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                        placeholder="e.g. Sprint 8"
                        required
                    />
                </label>

                <div className={styles.dateFields}>
                    <label className={styles.field}>
                        <span>Start date <span className={styles.required}>*</span></span>
                        <input
                            type="date"
                            min={today}
                            value={startDate}
                            onChange={(event) => setStartDate(event.target.value)}
                            disabled={isActiveSprint}
                            required
                            aria-label="Start date"
                        />
                    </label>
                    <div className={styles.field}>
                        <label id="duration-picker-label">Duration</label>
                        <div className={styles.durationPicker} ref={durationPickerRef}>
                            <button
                                type="button"
                                className={styles.durationPickerButton}
                                role="combobox"
                                aria-labelledby="duration-picker-label"
                                aria-haspopup="listbox"
                                aria-expanded={isDurationOpen}
                                onClick={() => setIsDurationOpen((open) => !open)}
                            >
                                {duration === "custom"
                                    ? "Custom"
                                    : `${Number(duration) / 7} ${Number(duration) === 7 ? "week" : "weeks"}`}
                                <span className={styles.durationPickerChevron} aria-hidden="true" />
                            </button>
                            {isDurationOpen && (
                                <div className={styles.durationPickerMenu}>
                                    <div
                                        className={styles.durationOptions}
                                        role="listbox"
                                        aria-label="Sprint duration"
                                    >
                                        {durationOptions.map((days) => (
                                            <button
                                                key={days}
                                                type="button"
                                                role="option"
                                                aria-selected={duration === String(days)}
                                                className={duration === String(days)
                                                    ? styles.durationOptionSelected
                                                    : styles.durationOption}
                                                onClick={() => {
                                                    setDuration(String(days));
                                                    setIsDurationOpen(false);
                                                }}
                                            >
                                                {days / 7} {days === 7 ? "week" : "weeks"}
                                            </button>
                                        ))}
                                        <button
                                            type="button"
                                            role="option"
                                            aria-selected={duration === "custom"}
                                            className={duration === "custom"
                                                ? styles.durationOptionSelected
                                                : styles.durationOption}
                                            onClick={() => {
                                                setDuration("custom");
                                                setIsDurationOpen(false);
                                            }}
                                        >
                                            Custom
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {duration === "custom" && (
                    <label className={styles.field}>
                        <span>Duration in days</span>
                        <input
                            type="number"
                            min={1}
                            max={365}
                            value={customDuration}
                            onChange={(event) => setCustomDuration(Number(event.target.value))}
                        />
                    </label>
                )}

                <label className={styles.field}>
                    <span>End date <span className={styles.required}>*</span></span>
                    <input
                        type="text"
                        value={endDate ? formatSprintDate(endDate) : ""}
                        readOnly
                        aria-label="Calculated end date"
                        aria-required="true"
                        required
                    />
                    <small>Calculated from the start date and duration.</small>
                </label>

                <label className={styles.field}>
                    <span>Sprint goal</span>
                    <textarea
                        value={goal}
                        onChange={(event) => setGoal(event.target.value)}
                        rows={3}
                        placeholder="What should the team achieve?"
                    />
                </label>

                <p className={styles.notice}>
                    This sprint will be available to all active teams.
                </p>

                {error && <p className={styles.error} role="alert">{error}</p>}
                </div>

                <footer className={`${styles.actions} ${modalStyles.footer}`}>
                    <Button type="button" variant="secondary" onClick={onClose} disabled={isSaving}>
                        Cancel
                    </Button>
                    <Button type="submit" disabled={isSaving}>
                        {isSaving ? "Saving..." : sprint ? "Save changes" : "Create sprint"}
                    </Button>
                </footer>
            </form>
        </Modal>
    );
}
