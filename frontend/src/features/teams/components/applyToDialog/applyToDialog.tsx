/**
 * Apply To Dialog
 *
 * Asks whether a team membership change applies only to the
 * selected sprint or also to the sprints after it.
 */

import type { ReactNode } from "react";
import Modal from "../../../../components/modal/Modal";
import Button from "../../../../components/button/Button";
import type { ApplyTo } from "../../teamsApi";
import styles from "./applyToDialog.module.css";

interface ApplyToDialogProps {
    // The change, e.g. "Add <b>Sara</b> to <b>Team O</b>".
    title: ReactNode;
    sprintName: string;
    onChoose: (applyTo: ApplyTo) => void;
    onCancel: () => void;
}

export default function ApplyToDialog({
    title,
    sprintName,
    onChoose,
    onCancel,
}: ApplyToDialogProps) {
    return (
        <Modal isOpen={true} onClose={onCancel}>
            <div className={styles.dialog}>
                <h2>{title}</h2>
                <p>
                    Should this change apply only to <strong>{sprintName}</strong>,
                    or also to all the sprints after it?
                </p>

                <div className={styles.actions}>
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
                </div>
            </div>
        </Modal>
    );
}