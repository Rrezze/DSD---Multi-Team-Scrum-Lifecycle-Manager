import useEscapeKey from "../../hooks/useEscapeKey";
import Button from "../button/Button";
import Modal from "../modal/Modal";
import modalStyles from "../modal/Modal.module.css";
import styles from "./discardChanges.module.css";

interface DiscardChangesProps {
    onKeepEditing: () => void;
    onDiscard: () => void;
}

export default function DiscardChanges({ onKeepEditing, onDiscard }: DiscardChangesProps) {
    useEscapeKey(true, onKeepEditing);

    return (
        <Modal
            isOpen
            onClose={onKeepEditing}
            labelledBy="discard-changes-title"
            fixedLayout
            showCloseButton={false}
        >
            <div className={modalStyles.content}>
                <header className={modalStyles.header}>
                    <div className="form-title">
                        <h2 id="discard-changes-title">Discard changes?</h2>
                    </div>
                </header>
                <p className={styles.message}>
                    You have unsaved changes. If you leave now, they will be lost.
                </p>
                <footer className={modalStyles.footer}>
                    {/* With the focus here, Enter can't save or discard by mistake */}
                    <Button type="button" variant="secondary" autoFocus onClick={onKeepEditing}>
                        Keep Editing
                    </Button>
                    <Button type="button" variant="danger" onClick={onDiscard}>
                        Discard Changes
                    </Button>
                </footer>
            </div>
        </Modal>
    );
}
