import type { ReactNode } from "react";
import styles from "./columnGrid.module.css";

// Shared layout wrapper that arranges multiple Column components.
interface ColumnGridProps {
    children: ReactNode;
    className?: string;
    ariaLabel?: string;
    ariaBusy?: boolean;
}

export default function ColumnGrid({
    children,
    className,
    ariaLabel,
    ariaBusy,
}: ColumnGridProps) {
    return (
        <div
            className={[styles.grid, className].filter(Boolean).join(" ")}
            aria-label={ariaLabel}
            aria-busy={ariaBusy}
        >
            {children}
        </div>
    );
}
