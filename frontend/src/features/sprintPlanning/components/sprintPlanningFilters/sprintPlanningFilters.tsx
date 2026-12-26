import {
    useEffect,
    useLayoutEffect,
    useRef,
    useState,
    useId,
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
    typeFilter: string[];
    onTypeFilterChange: (value: string[]) => void;
    estimateFilter: string[];
    onEstimateFilterChange: (value: string[]) => void;
    estimateValues: Array<number | null>;
    priorityFilter: string[];
    onPriorityFilterChange: (value: string[]) => void;
    teamFilter?: string[];
    onTeamFilterChange?: (value: string[]) => void;
    teams?: PlanningTeam[];
    statusFilter: string[];
    onStatusFilterChange: (value: string[]) => void;
}

interface CheckboxFilterOption {
    value: string;
    label: string;
}

function CheckboxFilter({
    label,
    options,
    placeholder,
    value,
    onChange,
}: {
    label: string;
    options: CheckboxFilterOption[];
    placeholder: string;
    value: string[];
    onChange: (value: string[]) => void;
}) {
    const [isExpanded, setIsExpanded] = useState(false);
    const optionsId = useId();
    const selectedLabel = value.length === 1
        ? options.find((option) => option.value === value[0])?.label ?? value[0]
        : value.length > 1
            ? `${value.length} selected`
            : placeholder;

    return (
        <div className={styles.filterDropdown}>
            <button
                type="button"
                className={styles.dropdownTrigger}
                aria-expanded={isExpanded}
                aria-controls={optionsId}
                onClick={() => setIsExpanded((expanded) => !expanded)}
            >
                <span className={styles.dropdownLabel}>{label}</span>
                <span className={styles.dropdownValue}>{selectedLabel}</span>
                <span className={styles.dropdownChevron} aria-hidden="true" />
            </button>
            {isExpanded && (
                <fieldset
                    id={optionsId}
                    className={styles.dropdownOptions}
                    aria-label={label}
                >
                    {options.map((option) => (
                        <label className={styles.checkboxOption} key={option.value}>
                            <input
                                type="checkbox"
                                checked={value.includes(option.value)}
                                onChange={() => onChange(
                                    value.includes(option.value)
                                        ? value.filter((selected) => selected !== option.value)
                                        : [...value, option.value]
                                )}
                            />
                            {option.label}
                        </label>
                    ))}
                </fieldset>
            )}
        </div>
    );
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
    priorityFilter,
    onPriorityFilterChange,
    teamFilter = [],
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
            // Stay inside the page content, so the sidebar isn't covered (S5-U7).
            const page = anchorElement.closest("main");
            const minLeft = Math.max(16, page?.getBoundingClientRect().left ?? 0);
            const width = Math.min(280, window.innerWidth - minLeft - 16);
            const left = Math.max(
                minLeft,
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
    const currentEstimates = estimateFilter.map((estimate) =>
        estimate === "not-estimated" ? null : Number(estimate)
    );
    const availableEstimates = [...new Set([
        ...estimateValues,
        ...currentEstimates,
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
                {!isOverview && (
                    <CheckboxFilter
                        label="Team"
                        placeholder="All teams"
                        options={[
                            { value: "none", label: "Unassigned" },
                            ...teams.map((team) => ({
                                value: String(team.id),
                                label: team.name,
                            })),
                        ]}
                        value={teamFilter}
                        onChange={(value) => onTeamFilterChange?.(value)}
                    />
                )}
                <CheckboxFilter
                    label="Ticket type"
                    placeholder="All types"
                    options={[
                        { value: "EPIC", label: "Epic" },
                        { value: "STORY", label: "Story" },
                        { value: "TASK", label: "Task" },
                        { value: "BUG", label: "Bug" },
                    ]}
                    value={typeFilter}
                    onChange={onTypeFilterChange}
                />
                <CheckboxFilter
                    label="Estimate points"
                    placeholder="All estimates"
                    options={availableEstimates.map((estimate) => (
                        estimate === null
                            ? { value: "not-estimated", label: "Not estimated" }
                            : { value: String(estimate), label: `${estimate} points` }
                    ))}
                    value={estimateFilter}
                    onChange={onEstimateFilterChange}
                />
                <CheckboxFilter
                    label="Priority"
                    placeholder="All priorities"
                    options={[
                        { value: "HIGH", label: "High" },
                        { value: "MEDIUM", label: "Medium" },
                        { value: "LOW", label: "Low" },
                    ]}
                    value={priorityFilter}
                    onChange={onPriorityFilterChange}
                />
                <CheckboxFilter
                    label="Status"
                    placeholder="All statuses"
                    options={[
                        { value: "TODO", label: "To do" },
                        { value: "IN_PROGRESS", label: "In progress" },
                        { value: "WAITING_FOR_QA", label: "Waiting for QA" },
                        { value: "IN_QA", label: "In QA" },
                        { value: "DONE", label: "Done" },
                    ]}
                    value={statusFilter}
                    onChange={onStatusFilterChange}
                />
            </div>
            <div className={styles.filterActions}>
                <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                        onTypeFilterChange([]);
                        onEstimateFilterChange([]);
                        onPriorityFilterChange([]);
                        if (!isOverview) onTeamFilterChange?.([]);
                        onStatusFilterChange([]);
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
