import { useEffect, useRef, useState } from "react";

import Button from "../../../../components/button/Button";
import Modal from "../../../../components/modal/Modal";
import { deleteTicket } from "../../productBacklogApi";
import type { BacklogTicket } from "../../productBacklogTypes";
import styles from "./deleteTicket.module.css";

interface DeleteTicketProps {
    ticket: BacklogTicket;
    onClose: () => void;
    onSuccess: () => void;
}

export default function DeleteTicket({ ticket, onClose, onSuccess }: DeleteTicketProps) {
    const [isDeleting, setIsDeleting] = useState(false);
    const [errorMessage, setErrorMessage] = useState("");

    const footer = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const trigger = document.activeElement;
        footer.current?.querySelector("button")?.focus();
        return () => {
            if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus();
        };
    }, []);

    const handleDelete = async () => {
        if (isDeleting) return;

        setIsDeleting(true);
        setErrorMessage("");
        try {
            await deleteTicket(ticket.id);
            onSuccess();
        } catch (error) {
            setErrorMessage(
                error instanceof Error ? error.message : "Failed to delete ticket."
            );
            setIsDeleting(false);
        }
    };

    return (
        <Modal
            isOpen
            onClose={() => !isDeleting && onClose()}
            labelledBy="delete-ticket-title"
            showCloseButton={false}
        >
            <div
                className={styles.container}
                onKeyDown={(event) => {
                    if (event.key === "Escape" && !isDeleting) onClose();
                    if (event.key === "Tab") {
                        event.preventDefault();
                        const buttons = footer.current?.querySelectorAll("button");
                        if (buttons) {
                            const next = event.target === buttons[0] ? buttons[1] : buttons[0];
                            next.focus();
                        }
                    }
                }}
            >
                <div className="form-title">
                    <h2 id="delete-ticket-title">Delete ticket</h2>
                </div>
                <p id="delete-ticket-warning">
                    Are you sure you want to delete <strong>#{ticket.id} — {ticket.title}</strong>?
                    This will also delete all child tickets, including nested tasks.
                    This action cannot be undone.
                </p>
                {errorMessage && (
                    <p className={styles.error} role="alert">{errorMessage}</p>
                )}
                <div ref={footer} className={styles.footer}>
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
                        onClick={handleDelete}
                    >
                        {isDeleting ? "Deleting..." : "Delete ticket"}
                    </Button>
                </div>
            </div>
        </Modal>
    );
}
