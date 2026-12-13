/**
 * Refine Capacity Dialog
 *
 * Lets the Engineering Manager choose the capacity a team uses in the
 * selected sprint: the one calculated from availability, or a custom
 * value. Optionally also for the sprints after it.
 */

import { useState } from "react";
import type { FormEvent } from "react";

import Button from "../../../../components/button/Button";
import Modal from "../../../../components/modal/Modal";
import modalStyles from "../../../../components/modal/Modal.module.css";
import type { ApplyTo } from "../../teamsApi";
import type { Team } from "../../teamsTypes";
import styles from "./refineCapacityDialog.module.css";

interface RefineCapacityDialogProps {
    team: Team;
    sprintName: string;
    onClose: () => void;
    // null: use the calculated capacity.
    onSave: (refinedPoints: number | null, applyTo: ApplyTo) => Promise<void>;
}

type CapacityMode = "calculated" | "custom";

export default function RefineCapacityDialog({
    team,
    sprintName,
    onClose,
    onSave,
}: RefineCapacityDialogProps) {
    const titleId = `refine-capacity-title-${team.id}`;
    const calculated = team.calculatedCapacityPoints ?? 0;
    const refined = team.refinedCapacityPoints;
    const isRefined = refined !== null && refined !== undefined;

    // Opens on what the team uses now.
    const [mode, setMode] = useState<CapacityMode>(
        isRefined ? "custom" : "calculated"
    );
    const [points, setPoints] = useState(String(refined ?? calculated));
    // Unchecked by default: only the selected sprint changes.
    const [applyToFollowing, setApplyToFollowing] = useState(false);
    const [error, setError] = useState("");
    const [isSaving, setIsSaving] = useState(false);

    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();

        let refinedPoints: number | null = null;
        if (mode === "custom") {
            const value = Number(points);
            if (points.trim() === "" || !Number.isInteger(value) || value < 0) {
                setError("Capacity must be a whole number of 0 or more.");
                return;
            }
            refinedPoints = value;
        }

        try {
            setIsSaving(true);
            setError("");
            await onSave(refinedPoints, applyToFollowing ? "following" : "sprint");
        } catch (saveError) {
            setError(
                saveError instanceof Error
                    ? saveError.message
                    : "Failed to save the team capacity."
            );
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <Modal
            isOpen={true}
            onClose={() => {
                if (!isSaving) onClose();
            }}
            labelledBy={titleId}
            fixedLayout
            showCloseButton={false}
        >
            <div className={modalStyles.content}>
                <header className={modalStyles.header}>
                    <div className="form-title">
                        <h2 id={titleId}>Refine Team Capacity</h2>
                        <p className="form-description">
                            {team.name} · {sprintName}
                        </p>
                    </div>
                </header>

                <form className={styles.form} onSubmit={handleSubmit}>
                    <div className={`${styles.formBody} ${modalStyles.scrollArea}`}>
                        <div
                            className={styles.options}
                            role="radiogroup"
                            aria-label="Capacity to use"
                        >
                            {/* Calculated capacity */}
                            <label
                                className={`${styles.option} ${
                                    mode === "calculated" ? styles.optionSelected : ""
                                }`}
                            >
                                <input
                                    type="radio"
                                    name="capacity-mode"
                                    checked={mode === "calculated"}
                                    onChange={() => setMode("calculated")}
                                    disabled={isSaving}
                                />
                                <span className={styles.optionLabel}>
                                    Calculated from availability
                                </span>
                                <strong className={styles.optionValue}>
                                    {calculated} PTS
                                </strong>
                            </label>

                            {/* Custom capacity */}
                            <label
                                className={`${styles.option} ${
                                    mode === "custom" ? styles.optionSelected : ""
                                }`}
                            >
                                <input
                                    type="radio"
                                    name="capacity-mode"
                                    checked={mode === "custom"}
                                    onChange={() => setMode("custom")}
                                    disabled={isSaving}
                                />
                                <span className={styles.optionLabel}>
                                    Custom capacity
                                </span>
                                <span className={styles.optionValue}>
                                    <input
                                        type="number"
                                        className={styles.pointsInput}
                                        aria-label="Custom capacity in points"
                                        min={0}
                                        step={1}
                                        value={points}
                                        onChange={(event) => {
                                            setPoints(event.target.value);
                                            setMode("custom");
                                        }}
                                        onFocus={() => setMode("custom")}
                                        disabled={isSaving}
                                    />
                                    PTS
                                </span>
                            </label>
                        </div>

                        <label className={styles.applyToOption}>
                            <input
                                type="checkbox"
                                checked={applyToFollowing}
                                onChange={(event) =>
                                    setApplyToFollowing(event.target.checked)
                                }
                                disabled={isSaving}
                            />
                            Also apply to the sprints after {sprintName}
                        </label>

                        {error && (
                            <p className={styles.errorMessage} role="alert">
                                {error}
                            </p>
                        )}
                    </div>

                    <footer className={modalStyles.footer}>
                        <Button
                            type="button"
                            variant="secondary"
                            disabled={isSaving}
                            onClick={onClose}
                        >
                            Cancel
                        </Button>
                        <Button type="submit" disabled={isSaving}>
                            {isSaving ? "Saving..." : "Save Changes"}
                        </Button>
                    </footer>
                </form>
            </div>
        </Modal>
    );
}