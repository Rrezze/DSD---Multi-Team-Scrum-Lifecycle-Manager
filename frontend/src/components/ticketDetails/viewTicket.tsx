import Modal from "../modal/Modal";
import modalStyles from "../modal/Modal.module.css";
import Button from "../button/Button";
import TicketFields, { type TicketDetailsData, type TicketFieldsOptions } from "./ticketFields";

import styles from "./viewTicket.module.css";

export type { TicketDetailsData };

interface TicketDetailsProps<TTicket extends TicketDetailsData> extends TicketFieldsOptions {
    ticket: TTicket | null;
    canEdit?: boolean;
    headerTitle?: string;
    onClose: () => void;
    onEdit: (ticket: TTicket) => void;
}

export default function TicketDetails<TTicket extends TicketDetailsData>({
    ticket,
    canEdit = false,
    headerTitle,
    onClose,
    onEdit,
    ...fieldsOptions
}: TicketDetailsProps<TTicket>) {
    return (
        <Modal
            isOpen={ticket !== null}
            onClose={onClose}
            labelledBy="ticket-details-title"
            fixedLayout
            showCloseButton={false}
        >
            {ticket && (
                <div className={`${styles.container} ${modalStyles.content}`}>
                    <header className={modalStyles.header}>
                        <div className="form-title">
                            <h2 id="ticket-details-title">
                                {headerTitle ?? `View Ticket #${ticket.id}`}
                            </h2>
                            <p className="form-description">
                                Created by: {ticket.created_by_name ?? "-"}
                            </p>
                        </div>
                    </header>
                    <div className={modalStyles.scrollArea}>
                        <TicketFields ticket={ticket} {...fieldsOptions} />
                    </div>
                    <footer className={modalStyles.footer}>
                        <Button type="button" variant="secondary" onClick={onClose}>
                            Cancel
                        </Button>
                        {canEdit && (
                            <Button type="button" onClick={() => onEdit(ticket)}>
                                Edit Ticket
                            </Button>
                        )}
                    </footer>
                </div>
            )}
        </Modal>
    );
}
