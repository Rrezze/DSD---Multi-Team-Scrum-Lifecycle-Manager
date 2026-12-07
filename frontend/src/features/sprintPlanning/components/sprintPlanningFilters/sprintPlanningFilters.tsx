import {
    useEffect,
    useLayoutEffect,
    useRef,
    useState,
    type CSSProperties,
} from "react";
import { createPortal } from "react-dom";

import Button from "../../../../components/button/Button";
import type { PlanningTeam } from "../../sprintPlanningTypes";
import styles from "./sprintPlanningFilters.module.css";

interface SprintPlanningFiltersProps {
    variant: "overview" | "backlog" | "sprint";
    isOpen: boolean;
    anchorElement: HTMLButtonElement | null;
    onClose: () => void;
    typeFilter: string;
    onTypeFilterChange: (value: string) => void;
    estimateFilter: string;
    onEstimateFilterChange: (value: string) => void;
    estimateValues: Array<number | null>;
    teamFilter?: string;
    onTeamFilterChange?: (value: string) => void;
    teams?: PlanningTeam[];
    statusFilter: string;
    onStatusFilterChange: (value: string) => void;
}

export default function SprintPlanningFilters({
    variant,
    isOpen,
    anchorElement,
    onClose,
    typeFilter,
    onTypeFilterChange,
    estimateFilter,
    onEstimateFilterChange,
    estimateValues,
    teamFilter = "",
    onTeamFilterChange,
    teams = [],
    statusFilter,
    onStatusFilterChange,
}: SprintPlanningFiltersProps) {
    const popoverRef = useRef<HTMLDivElement>(null);
    const [position, setPosition] = useState<CSSProperties | null>(null);

    useLayoutEffect(() => {
        if (!isOpen) {
            setPosition(null);
            return;
        }

        const updatePosition = () => {
            if (!anchorElement) return;

            const bounds = anchorElement.getBoundingClientRect();
            const width = Math.min(280, window.innerWidth - 32);
            const left = Math.max(
                16,
                Math.min(bounds.right - width, window.innerWidth - width - 16)
            );
            const top = bounds.bottom + 8;

            setPosition({
                top,
                left,
                width,
                maxHeight: Math.max(120, window.innerHeight - top - 16),
            });
        };

        updatePosition();
        window.addEventListener("resize", updatePosition);
        window.addEventListener("scroll", updatePosition, true);
        return () => {
            window.removeEventListener("resize", updatePosition);
            window.removeEventListener("scroll", updatePosition, true);
        };
    }, [anchorElement, isOpen]);

    useEffect(() => {
        if (!isOpen) return;

        const handlePointerDown = (event: PointerEvent) => {
            if (!(event.target instanceof Node)) return;
            if (popoverRef.current?.contains(event.target)) return;
            if (anchorElement?.contains(event.target)) return;
            onClose();
        };

        document.addEventListener("pointerdown", handlePointerDown);
        return () => document.removeEventListener("pointerdown", handlePointerDown);
    }, [anchorElement, isOpen, onClose]);

    if (!isOpen || !position) return null;

    const isOverview = variant === "overview";
    const currentEstimate = estimateFilter === "not-estimated"
        ? null
        : estimateFilter
            ? Number(estimateFilter)
            : undefined;
    const availableEstimates = [...new Set([
        ...estimateValues,
        ...(currentEstimate === undefined ? [] : [currentEstimate]),
    ])].sort((left, right) => {
        if (left === right) return 0;
        if (left === null) return -1;
        if (right === null) return 1;
        return left - right;
    });
    const filterTitle = variant === "overview"
        ? "Filter backlog"
        : variant === "backlog"
            ? "Filter sprint backlog"
            : "Filter sprint tickets";

    return createPortal(
        <div
            ref={popoverRef}
            className={styles.filterPopover}
            style={position}
            role="dialog"
            aria-label={filterTitle}
        >
            <h2>{filterTitle}</h2>
            <div className={styles.filterFields}>
                {isOverview ? (
                    <label>
                        Ticket type
                        <select
                            value={typeFilter}
                            onChange={(event) => onTypeFilterChange(event.target.value)}
                        >
                            <option value="">All types</option>
                            <option value="EPIC">Epic</option>
                            <option value="STORY">Story</option>
                            <option value="TASK">Task</option>
                            <option value="BUG">Bug</option>
                        </select>
                    </label>
                ) : (
                    <>
                        <label>
                            Team
                            <select
                                value={teamFilter}
                                onChange={(event) => onTeamFilterChange?.(event.target.value)}
                            >
                                <option value="">All teams</option>
                                <option value="unassigned">Unassigned</option>
                                {teams.map((team) => (
                                    <option key={team.id} value={String(team.id)}>
                                        {team.name}
                                    </option>
                                ))}
                            </select>
                        </label>
                        <label>
                            Ticket type
                            <select
                                value={typeFilter}
                                onChange={(event) => onTypeFilterChange(event.target.value)}
                            >
                                <option value="">All types</option>
                                <option value="EPIC">Epic</option>
                                <option value="STORY">Story</option>
                                <option value="TASK">Task</option>
                                <option value="BUG">Bug</option>
                            </select>
                        </label>
                    </>
                )}
                <label>
                    Estimate points
                    <select
                        value={estimateFilter}
                        onChange={(event) => onEstimateFilterChange(event.target.value)}
                    >
                        <option value="">All estimates</option>
                        {availableEstimates.map((estimate) => (
                            estimate === null
                                ? <option key="not-estimated" value="not-estimated">Not estimated</option>
                                : <option key={estimate} value={String(estimate)}>{estimate} points</option>
                        ))}
                    </select>
                </label>
                <label>
                    Status
                    <select
                        value={statusFilter}
                        onChange={(event) => onStatusFilterChange(event.target.value)}
                    >
                        <option value="">All statuses</option>
                        <option value="TODO">To do</option>
                        <option value="IN_PROGRESS">In progress</option>
                        <option value="WAITING_FOR_QA">Waiting for QA</option>
                        <option value="IN_QA">In QA</option>
                        <option value="DONE">Done</option>
                    </select>
                </label>
            </div>
            <div className={styles.filterActions}>
                <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                        onTypeFilterChange("");
                        onEstimateFilterChange("");
                        if (!isOverview) onTeamFilterChange?.("");
                        onStatusFilterChange("");
                    }}
                >
                    Clear
                </Button>
                <Button type="button" onClick={onClose}>Apply</Button>
            </div>
        </div>,
        document.body
    );
}
