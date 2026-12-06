import styles from "./Modal.module.css";

interface ModalProps {
    isOpen: boolean;
    onClose: () => void;
    labelledBy?: string;
    fixedLayout?: boolean;
    showCloseButton?: boolean;
    children: React.ReactNode;
}

export default function Modal({
    isOpen,
    onClose,
    labelledBy,
    fixedLayout = false,
    children,
}: ModalProps) {
    if (!isOpen) {
        return null;
    }

    return (
        <div
            className={styles.overlay}
            onClick={onClose}
        >
            <div
                className={`${styles.modal} ${fixedLayout ? styles.fixedLayout : ""}`}
                role="dialog"
                aria-modal="true"
                aria-labelledby={labelledBy}
                onClick={(event) => event.stopPropagation()}
            >
                {children}
            </div>
        </div>
    );
}
