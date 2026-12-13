import Button from "../../../../components/button/Button";
import Modal from "../../../../components/modal/Modal";
import modalStyles from "../../../../components/modal/Modal.module.css";
import type { SprintDraft } from "../../sprintPlanningTypes";
import { formatSprintDate } from "../../sprintPlanningUtils";
import styles from "./deleteSprint.module.css";

interface DeleteSprintProps {
    isOpen: boolean;
    sprint: SprintDraft | null;
    plannedTicketCount: number;
    isDeleting: boolean;
    error: string;
    onClose: () => void;
    onDelete: () => void;
}

export default function DeleteSprint({
    isOpen,
    sprint,
    plannedTicketCount,
    isDeleting,
    error,
    onClose,
    onDelete,
}: DeleteSprintProps) {
    return (
        <Modal
            isOpen={isOpen && sprint !== null}
            onClose={() => {
                if (!isDeleting) onClose();
            }}
            labelledBy="delete-sprint-title"
            fixedLayout
            showCloseButton={false}
        >
            <div className={`${styles.deleteDialog} ${modalStyles.content}`}>
                <header className={modalStyles.header}>
                    <div className="form-title">
                        <h2 id="delete-sprint-title">Delete {sprint?.name}?</h2>
                    </div>
                </header>
                <div className={`${styles.deleteBody} ${modalStyles.scrollArea}`}>
                    <p className={styles.deleteText}>
                        {sprint && (
                            <>
                                {sprint.name} ({formatSprintDate(sprint.startDate)} –{" "}
                                {formatSprintDate(sprint.endDate)}) has not started yet.
                                <br />
                                Its {plannedTicketCount} planned{" "}
                                {plannedTicketCount === 1 ? "ticket" : "tickets"} from all teams
                                will go back to the product backlog.
                                <br />
                                The sprint will be removed for all teams.
                            </>
                        )}
                    </p>
                    {error && <p className={styles.deleteError} role="alert">{error}</p>}
                </div>
                <footer className={`${styles.deleteActions} ${modalStyles.footer}`}>
                    <Button
                        type="button"
                        variant="secondary"
                        disabled={isDeleting}
                        onClick={onClose}
                    >
                        Cancel
                    </Button>
                    <Button
                        type="button"
                        variant="danger"
                        disabled={isDeleting}
                        onClick={onDelete}
                    >
                        {isDeleting ? "Deleting..." : "Delete sprint"}
                    </Button>
                </footer>
            </div>
        </Modal>
    );
}
