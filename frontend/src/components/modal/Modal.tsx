import { CloseIcon } from "../icons/Icons";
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
    showCloseButton = true,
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

                {showCloseButton && (
                    <button
                        type="button"
                        className={styles.closeButton}
                        onClick={onClose}
                        aria-label="Close modal"
                    >
                        <CloseIcon size={16} />
                    </button>
                )}

                {children}
            </div>
        </div>
    );
}
