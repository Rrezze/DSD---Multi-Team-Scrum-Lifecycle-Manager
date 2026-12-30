import Modal from "../modal/Modal";
import modalStyles from "../modal/Modal.module.css";
import { updateTicket } from "../../features/productBacklog/productBacklogApi";
import type { BacklogTicket } from "../../features/productBacklog/productBacklogTypes";
import TicketForm from "./ticketForm";
import type {
    EditTicketData,
    EditTicketFormPayload,
    TicketFormOptions,
} from "./ticketForm";
import styles from "./editTicket.module.css";

interface EditTicketProps extends TicketFormOptions {
    ticket: EditTicketData | null;
    // Replaces the default save, for pages with their own API call.
    onSave?: (ticketId: number, payload: EditTicketFormPayload) => Promise<void>;
    onClose: () => void;
    onSuccess?: (ticket: BacklogTicket) => void;
}

/** The pop-up to edit a ticket. The backlog shows the same form in its drawer. */
export default function EditTicket({
    ticket,
    onSave,
    onClose,
    onSuccess,
    ...formOptions
}: EditTicketProps) {
    const handleSave = async (ticketId: number, payload: EditTicketFormPayload) => {
        if (onSave) {
            await onSave(ticketId, payload);
        } else {
            const updatedTicket = await updateTicket(ticketId, payload);
            onSuccess?.(updatedTicket);
        }
        onClose();
    };

    return (
        <Modal
            isOpen={ticket !== null}
            onClose={onClose}
            labelledBy="edit-ticket-title"
            fixedLayout
            showCloseButton={false}
        >
            {ticket && (
                <TicketForm
                    {...formOptions}
                    key={ticket.id}
                    ticket={ticket}
                    header={
                        <header className={modalStyles.header}>
                            <div className="form-title">
                                <h2 id="edit-ticket-title"> Edit Ticket </h2>
                                <p className="form-description">
                                    Modify the chosen ticket's details.
                                </p>
                            </div>
                        </header>
                    }
                    layout={{
                        form: `${styles.container} ${modalStyles.content}`,
                        body: modalStyles.scrollArea,
                        footer: modalStyles.footer,
                    }}
                    onSave={handleSave}
                    onCancel={onClose}
                />
            )}
        </Modal>
    );
}
