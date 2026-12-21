/**
 * Apply To Dialog
 *
 * Asks whether a change (a new team or a team membership) applies
 * only to the selected sprint or also to the sprints after it.
 */

import type { ReactNode } from "react";
import Modal from "../../../../components/modal/Modal";
import Button from "../../../../components/button/Button";
import modalStyles from "../../../../components/modal/Modal.module.css";
import type { ApplyTo } from "../../teamsApi";
import styles from "./applyToDialog.module.css";

interface ApplyToDialogProps {
    // The change, e.g. "Add <b>Sara</b> to <b>Team O</b>".
    title: ReactNode;
    sprintName: string;
    // Replaces the default "Should this change apply only to..." question.
    question?: ReactNode;
    // Optional warning under the question, e.g. about a refined capacity.
    warning?: ReactNode;
    onChoose: (applyTo: ApplyTo) => void;
    onCancel: () => void;
}

export default function ApplyToDialog({
    title,
    sprintName,
    question,
    warning,
    onChoose,
    onCancel,
}: ApplyToDialogProps) {
    return (
        <Modal
            isOpen={true}
            onClose={onCancel}
            labelledBy="apply-to-title"
            fixedLayout
            showCloseButton={false}
        >
            <div className={`${styles.dialog} ${modalStyles.content}`}>
                <header className={modalStyles.header}>
                    <div className="form-title">
                        <h2 id="apply-to-title">{title}</h2>
                    </div>
                </header>

                <div className={modalStyles.scrollArea}>
                    <p>
                        {question ?? (
                            <>
                                Should this change apply only to <strong>{sprintName}</strong>,
                                or also to all the sprints after it?
                            </>
                        )}
                    </p>
                    {warning && (
                        <p className={styles.warning} role="note">
                            {warning}
                        </p>
                    )}
                </div>

                <footer className={`${styles.actions} ${modalStyles.footer}`}>
                    <Button type="button" variant="secondary" onClick={onCancel}>
                        Cancel
                    </Button>
                    <Button
                        type="button"
                        variant="secondary"
                        onClick={() => onChoose("sprint")}
                    >
                        Only this sprint
                    </Button>
                    <Button
                        type="button"
                        onClick={() => onChoose("following")}
                    >
                        This and following sprints
                    </Button>
                </footer>
            </div>
        </Modal>
    );
}