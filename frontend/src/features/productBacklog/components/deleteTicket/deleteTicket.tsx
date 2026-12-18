import Button from "../../../../components/button/Button";
import Modal from "../../../../components/modal/Modal";
import modalStyles from "../../../../components/modal/Modal.module.css";
import type { BacklogTicket } from "../../productBacklogTypes";
import styles from "./deleteTicket.module.css";

interface DeleteTicketProps {
    isOpen: boolean;
    ticket: BacklogTicket | null;
    isDeleting: boolean;
    error: string;
    onClose: () => void;
    onDelete: () => void;
}

export default function DeleteTicket({
    isOpen,
    ticket,
    isDeleting,
    error,
    onClose,
    onDelete,
}: DeleteTicketProps) {
    return (
        <Modal
            isOpen={isOpen && ticket !== null}
            onClose={() => {
                if (!isDeleting) onClose();
            }}
            labelledBy="delete-ticket-title"
            fixedLayout
            showCloseButton={false}
        >
            <div className={`${styles.deleteDialog} ${modalStyles.content}`}>
                <header className={modalStyles.header}>
                    <div className="form-title">
                        <h2 id="delete-ticket-title">Delete ticket</h2>
                    </div>
                </header>
                <div className={`${styles.deleteBody} ${modalStyles.scrollArea}`}>
                    <p id="delete-ticket-warning" className={styles.deleteText}>
                        {ticket && (
                            <>
                                Are you sure you want to delete{" "}
                                <strong>#{ticket.id} — {ticket.title}</strong>?
                                <br />
                                This will also delete all child tickets, including nested tasks.
                                <br />
                                This action cannot be undone.
                            </>
                        )}
                    </p>
                    {error && (
                        <p className={styles.deleteError} role="alert">{error}</p>
                    )}
                </div>
                <footer className={`${styles.deleteActions} ${modalStyles.footer}`}>
                    <Button
                        type="button"
                        variant="secondary"
                        aria-describedby="delete-ticket-warning"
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
                        {isDeleting ? "Deleting..." : "Delete ticket"}
                    </Button>
                </footer>
            </div>
        </Modal>
    );
}
