import Modal from "../../../../components/modal/Modal";
import modalStyles from "../../../../components/modal/Modal.module.css";
import Button from "../../../../components/button/Button";
import SharedEditTicket from "../../../../components/ticketEdit/editTicket";
import type { BacklogTicket } from "../../productBacklogTypes";

interface EditTicketProps {
    ticket: BacklogTicket | null;
    tickets: BacklogTicket[];
    isLoading: boolean;
    error: string;
    onClose: () => void;
    onSuccess: () => void;
}

export default function EditTicket({
    ticket,
    tickets,
    isLoading,
    error,
    onClose,
    onSuccess,
}: EditTicketProps) {
    if (isLoading || !ticket) {
        return (
            <Modal
                isOpen
                onClose={onClose}
                labelledBy="edit-ticket-status-title"
                fixedLayout
                showCloseButton={false}
            >
                <div className={modalStyles.content}>
                    <header className={modalStyles.header}>
                        <div className="form-title">
                            <h2 id="edit-ticket-status-title">Edit Ticket</h2>
                        </div>
                    </header>
                    <div className={modalStyles.scrollArea}>
                        {isLoading ? (
                            <p role="status">Loading ticket details...</p>
                        ) : (
                            <p role="alert">{error}</p>
                        )}
                    </div>
                    <footer className={modalStyles.footer}>
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={onClose}
                        >
                            Cancel
                        </Button>
                    </footer>
                </div>
            </Modal>
        );
    }

    return (
        <SharedEditTicket
            ticket={ticket}
            tickets={tickets}
            showPriority
            truncateTeamNames
            estimateRequired={false}
            onClose={onClose}
            onSuccess={onSuccess}
        />
    );
}
