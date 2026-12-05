/**
 * Delete Team Dialog
 *
 * Asks the Engineering Manager to confirm before a team is deleted.
 * Uses a modal instead of window.confirm, so the browser can't
 * let the user turn the confirmation off.
 */

import Button from "../../../../components/button/Button";
import Modal from "../../../../components/modal/Modal";
import modalStyles from "../../../../components/modal/Modal.module.css";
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
            fixedLayout
            showCloseButton={false}
        >
            <div className={`${styles.content} ${modalStyles.content}`}>
                <header className={modalStyles.header}>
                    <div className="form-title">
                        <h2 id={titleId}>Delete {team.name}?</h2>
                    </div>
                </header>

                <div className={modalStyles.scrollArea}>
                    <p className="form-description">
                        Its members will go back to "Not in a Team".
                    </p>
                </div>

                <footer className={`${styles.footer} ${modalStyles.footer}`}>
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
                </footer>
            </div>
        </Modal>
    );
}