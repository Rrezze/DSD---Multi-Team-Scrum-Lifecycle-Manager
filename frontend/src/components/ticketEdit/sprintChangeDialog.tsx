/**
 * Sprint Change Dialog
 *
 * Warns that some teams of a ticket aren't in the sprint it's being moved to,
 * so they will be removed from the ticket (UC-03, BR-14).
 */

import Button from "../button/Button";
import Modal from "../modal/Modal";
import modalStyles from "../modal/Modal.module.css";
import styles from "./editTicket.module.css";

interface SprintChangeDialogProps {
    // null when the ticket goes back to the product backlog
    sprintName: string | null;
    teamNames: string[];
    onConfirm: () => void;
    onCancel: () => void;
}

export default function SprintChangeDialog({
    sprintName,
    teamNames,
    onConfirm,
    onCancel,
}: SprintChangeDialogProps) {
    return (
        <Modal
            isOpen
            onClose={onCancel}
            labelledBy="sprint-change-title"
            fixedLayout
            showCloseButton={false}
        >
            <div className={modalStyles.content}>
                <header className={modalStyles.header}>
                    <div className="form-title">
                        <h2 id="sprint-change-title">Change sprint?</h2>
                    </div>
                </header>
                <div className={`${styles.sprintWarning} ${modalStyles.scrollArea}`} role="note">
                    <p>
                        {sprintName === null
                            ? "These teams are no longer active"
                            : <>These teams are not in <strong>{sprintName}</strong></>}
                        {" "}and will be removed from the ticket:
                    </p>
                    <ul>
                        {teamNames.map((name) => <li key={name}>{name}</li>)}
                    </ul>
                </div>
                <footer className={modalStyles.footer}>
                    <Button type="button" variant="secondary" onClick={onCancel}>
                        Cancel
                    </Button>
                    <Button type="button" onClick={onConfirm}>
                        Change Sprint
                    </Button>
                </footer>
            </div>
        </Modal>
    );
}
