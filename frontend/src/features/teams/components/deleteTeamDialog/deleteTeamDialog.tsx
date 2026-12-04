/**
 * Delete Team Dialog
 *
 * Asks the Engineering Manager to confirm before a team is deleted.
 * Uses a modal instead of window.confirm, so the browser can't
 * let the user turn the confirmation off.
 */

import Button from "../../../../components/button/Button";
import Modal from "../../../../components/modal/Modal";
import type { Team } from "../../teamsTypes";
import styles from "./deleteTeamDialog.module.css";

interface DeleteTeamDialogProps {
    team: Team;
    isDeleting: boolean;
    onCancel: () => void;
    onConfirm: () => void;
}

export default function DeleteTeamDialog({
    team,
    isDeleting,
    onCancel,
    onConfirm,
}: DeleteTeamDialogProps) {
    const titleId = `delete-team-title-${team.id}`;

    return (
        <Modal
            isOpen={true}
            onClose={() => {
                if (!isDeleting) onCancel();
            }}
            labelledBy={titleId}
        >
                       <div className={styles.content}>
                <div className="form-title">
                    <h2 id={titleId}>Delete {team.name}?</h2>
                    <p className="form-description">
                        Its members will go back to "Not in a Team".
                    </p>
                </div>

                <div className={styles.footer}>
                    <Button
                        type="button"
                        variant="secondary"
                        disabled={isDeleting}
                        onClick={onCancel}
                    >
                        Cancel
                    </Button>
                    <Button
                        type="button"
                        variant="danger"
                        disabled={isDeleting}
                        onClick={onConfirm}
                    >
                        {isDeleting ? "Deleting..." : "Delete team"}
                    </Button>
                </div>
            </div>
        </Modal>
    );
}