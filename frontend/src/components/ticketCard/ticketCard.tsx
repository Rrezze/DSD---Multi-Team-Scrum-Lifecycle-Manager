import type {
    DragEventHandler,
    MouseEventHandler,
    ReactNode,
} from "react";
import styles from "./ticketCard.module.css";

export const ticketCardStyles = {
    cardTop: styles.cardTop,
    typeBadge: styles.typeBadge,
    priorityBadge: styles.priorityBadge,
    ticketId: styles.ticketId,
    title: styles.title,
    cardFooter: styles.cardFooter,
    points: styles.points,
    cardMeta: styles.cardMeta,
};

export const MAX_TICKET_TITLE_CHARACTERS = 70;

export function truncateTicketTitle(
    title: string,
    maxCharacters = MAX_TICKET_TITLE_CHARACTERS
): string {
    const characters = Array.from(title);
    if (characters.length <= maxCharacters) {
        return title;
    }

    return `${characters.slice(0, maxCharacters - 1).join("")}…`;
}

interface TicketCardTitleProps {
    title: string;
    className?: string;
}

export function TicketCardTitle({ title, className }: TicketCardTitleProps) {
    return (
        <span
            className={[styles.title, className].filter(Boolean).join(" ")}
            title={title}
        >
            {truncateTicketTitle(title)}
        </span>
    );
}

export type TicketCardPriority = "HIGH" | "MEDIUM" | "LOW";

const priorityClasses: Record<TicketCardPriority, string> = {
    HIGH: styles.high,
    MEDIUM: styles.medium,
    LOW: styles.low,
};

export function getTicketCardPriorityClass(priority: TicketCardPriority) {
    return priorityClasses[priority];
}

interface TicketCardBaseProps {
    children: ReactNode;
    className?: string;
    compact?: boolean;
    assignmentState?: "assigned" | "current-user" | "unassigned";
}

interface ButtonTicketCardProps extends TicketCardBaseProps {
    as: "button";
    ariaLabel: string;
    draggable: boolean;
    onClick: MouseEventHandler<HTMLButtonElement>;
    onDragStart?: DragEventHandler<HTMLButtonElement>;
    onDragEnd?: DragEventHandler<HTMLButtonElement>;
}

interface ArticleTicketCardProps extends TicketCardBaseProps {
    as: "article";
    draggable?: boolean;
    onClick?: MouseEventHandler<HTMLElement>;
    onDragStart?: DragEventHandler<HTMLElement>;
    onDragEnd?: DragEventHandler<HTMLElement>;
}

type TicketCardProps = ButtonTicketCardProps | ArticleTicketCardProps;

export default function TicketCard(props: TicketCardProps) {
    const isDraggable = Boolean(props.draggable);
    const className = [
        styles.card,
        props.className,
        props.compact ? styles.compact : "",
        props.as === "article" && props.onClick ? styles.clickable : "",
        isDraggable ? styles.draggable : "",
    ].filter(Boolean).join(" ");

    if (props.as === "button") {
        return (
            <button
                type="button"
                className={className}
                data-assignment-state={props.assignmentState}
                draggable={props.draggable}
                onClick={props.onClick}
                onDragStart={props.onDragStart}
                onDragEnd={props.onDragEnd}
                aria-label={props.ariaLabel}
            >
                {props.children}
            </button>
        );
    }

    return (
        <article
            className={className}
            data-assignment-state={props.assignmentState}
            draggable={isDraggable}
            onClick={props.onClick}
            onDragStart={props.onDragStart}
        >
            {props.children}
        </article>
    );
}
