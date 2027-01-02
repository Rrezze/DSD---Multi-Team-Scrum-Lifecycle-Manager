/**
 * Removal Warning
 *
 * Asks for confirmation before a change that removes teams or assignees from
 * a ticket, because they don't fit its new sprint or teams (BR-14, UC-12).
 */

import { useState } from "react";

import useEscapeKey from "../../hooks/useEscapeKey";
import Button from "../button/Button";
import Modal from "../modal/Modal";
import modalStyles from "../modal/Modal.module.css";
import styles from "./removalWarning.module.css";

export interface Removal {
    title: string;
    confirmLabel: string;
    // Tells the warnings apart when several tickets are changed in a row.
    ticketTitle?: string;
    // The new sprint, named when teams are removed.
    sprintName?: string;
    teamNames?: string[];
    assigneeNames?: string[];
}

export default function useRemovalWarning() {
    // Warnings are shown one at a time, so a new one never replaces another
    // that is still waiting for an answer.
    const [questions, setQuestions] = useState<
        (Removal & { resolve: (confirmed: boolean) => void })[]
    >([]);
    const question = questions[0];

    // Resolves to true without asking when nothing would be removed.
    const confirmRemoval = (removal: Removal): Promise<boolean> => {
        if (!removal.teamNames?.length && !removal.assigneeNames?.length) {
            return Promise.resolve(true);
        }
        return new Promise((resolve) =>
            setQuestions((current) => [...current, { ...removal, resolve }])
        );
    };

    const answer = (confirmed: boolean) => {
        question?.resolve(confirmed);
        setQuestions((current) => current.filter((item) => item !== question));
    };

    useEscapeKey(question !== undefined, () => answer(false));

    const removalWarning = question && (
        <Modal
            isOpen
            onClose={() => answer(false)}
            labelledBy="removal-warning-title"
            fixedLayout
            showCloseButton={false}
        >
            <div className={modalStyles.content}>
                <header className={modalStyles.header}>
                    <div className="form-title">
                        <h2 id="removal-warning-title">{question.title}</h2>
                    </div>
                </header>
                <div className={`${styles.warning} ${modalStyles.scrollArea}`} role="note">
                    {question.ticketTitle && (
                        <p>Ticket: <strong>{question.ticketTitle}</strong></p>
                    )}
                    {!!question.teamNames?.length && (
                        <div>
                            <p>
                                These teams are not in{" "}
                                <strong>{question.sprintName ?? "the new sprint"}</strong>{" "}
                                and will be removed from the ticket:
                            </p>
                            <ul>
                                {question.teamNames.map((name) => <li key={name}>{name}</li>)}
                            </ul>
                        </div>
                    )}
                    {!!question.assigneeNames?.length && (
                        <div>
                            <p>
                                These assignees will not be in any of the ticket's teams
                                and will be removed from the ticket:
                            </p>
                            <ul>
                                {question.assigneeNames.map((name) => <li key={name}>{name}</li>)}
                            </ul>
                        </div>
                    )}
                </div>
                <footer className={modalStyles.footer}>
                    <Button type="button" variant="secondary" onClick={() => answer(false)}>
                        Cancel
                    </Button>
                    <Button type="button" onClick={() => answer(true)}>
                        {question.confirmLabel}
                    </Button>
                </footer>
            </div>
        </Modal>
    );

    return { confirmRemoval, removalWarning };
}
