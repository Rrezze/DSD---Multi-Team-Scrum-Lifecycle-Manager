import styles from "./ticketFields.module.css";

function getInitials(name: string): string {
    return name
        .split(/\s+/)
        .map((part) => part[0] ?? "")
        .join("")
        .slice(0, 2)
        .toUpperCase();
}

/** The assignees of a ticket, read-only: in its details and in the edit form. */
export default function AssigneeList({ names }: { names: string[] }) {
    return (
        <div className={styles.assigneeList}>
            {names.length > 0 ? (
                names.map((name, index) => (
                    <span key={`${name}-${index}`} className={styles.assigneeBadge}>
                        <span className={styles.avatar} aria-hidden="true">
                            {getInitials(name)}
                        </span>
                        {name}
                    </span>
                ))
            ) : (
                <p className={styles.fieldValue}>Unassigned</p>
            )}
        </div>
    );
}
