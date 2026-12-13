import type { DragEventHandler, ReactNode } from "react";
import styles from "./column.module.css";

// Shared shell for a single board lane or planning panel.
interface ColumnProps {
    title: string;
    count?: number;
    countLabel?: string;
    ariaLabel?: string;
    headingId?: string;
    headerContent?: ReactNode;
    headerActions?: ReactNode;
    children: ReactNode;
    emptyMessage?: string;
    className?: string;
    headerClassName?: string;
    contentClassName?: string;
    onDragOver?: DragEventHandler<HTMLElement>;
    onDrop?: DragEventHandler<HTMLElement>;
}

export default function Column({
    title,
    count,
    countLabel = "items",
    ariaLabel = title,
    headingId,
    headerContent,
    headerActions,
    children,
    emptyMessage,
    className,
    headerClassName,
    contentClassName,
    onDragOver,
    onDrop,
}: ColumnProps) {
    return (
        <section
            className={[styles.column, className].filter(Boolean).join(" ")}
            aria-label={ariaLabel}
            aria-labelledby={headingId}
            onDragOver={onDragOver}
            onDrop={onDrop}
        >
            <header className={[styles.columnHeader, headerClassName].filter(Boolean).join(" ")}>
                {headerContent ?? (
                    <>
                        <h2 id={headingId}>{title}</h2>
                        {count !== undefined && (
                            <span className={styles.count} aria-label={`${count} ${countLabel}`}>
                                {count}
                            </span>
                        )}
                        {headerActions}
                    </>
                )}
            </header>
            <div className={[styles.columnContent, contentClassName].filter(Boolean).join(" ")}>
                {children}
                {emptyMessage && <div className={styles.emptyState}>{emptyMessage}</div>}
            </div>
        </section>
    );
}
