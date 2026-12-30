import Button from "../../../../components/button/Button";
import styles from "./ticketDrawer.module.css";

interface TicketEditBodyProps {
    onCancel: () => void;
}

/** The form to edit the ticket. The fields and Save come with S6-11. */
export default function TicketEditBody({ onCancel }: TicketEditBodyProps) {
    return (
        <>
            <div className={styles.body} />
            <footer className={styles.footer}>
                <Button type="button" variant="secondary" onClick={onCancel}>
                    Cancel
                </Button>
            </footer>
        </>
    );
}
