import {
    useEffect,
    useLayoutEffect,
    useRef,
    useState,
    useId,
    type CSSProperties,
    type ReactNode,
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
    // At most one range ("3-8", "3-" or "-8") and "not-estimated".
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

function FilterDropdown({
    label,
    selectedLabel,
    wrapSelectedLabel = false,
    collapsedMessage,
    children,
}: {
    label: string;
    selectedLabel: string;
    wrapSelectedLabel?: boolean;
    // Shown under the closed dropdown.
    collapsedMessage?: ReactNode;
    children: ReactNode;
}) {
    const [isExpanded, setIsExpanded] = useState(false);
    const optionsId = useId();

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
                <span className={`${styles.dropdownValue} ${wrapSelectedLabel ? styles.wrappedValue : ""}`}>
                    {selectedLabel}
                </span>
                <span className={styles.dropdownChevron} aria-hidden="true" />
            </button>
            {isExpanded ? (
                <fieldset
                    id={optionsId}
                    className={styles.dropdownOptions}
                    aria-label={label}
                >
                    {children}
                </fieldset>
            ) : collapsedMessage}
        </div>
    );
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
    const selectedLabel = value.length === 1
        ? options.find((option) => option.value === value[0])?.label ?? value[0]
        : value.length > 1
            ? `${value.length} selected`
            : placeholder;

    return (
        <FilterDropdown label={label} selectedLabel={selectedLabel}>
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
        </FilterDropdown>
    );
}

const NOT_ESTIMATED = "not-estimated";

// The fields show 0 and the highest estimate when there is no limit.
function getPointsRange(estimateFilter: string[], highest: number) {
    const range = estimateFilter.find((value) => value !== NOT_ESTIMATED);
    const [min = "", max = ""] = range?.split("-") ?? [];
    const shownMin = min || "0";
    const shownMax = max || String(highest);
    return { min, max, shownMin, shownMax, isInvalid: Number(shownMin) > Number(shownMax) };
}

function toEstimateFilter(min: string, max: string, isNotEstimated: boolean) {
    return [
        ...(min || max ? [`${min}-${max}`] : []),
        ...(isNotEstimated ? [NOT_ESTIMATED] : []),
    ];
}

// A min of 0 and a max at the end of the slider are no limits.
function withoutEndLimits(estimateFilter: string[], highest: number) {
    const { min, max } = getPointsRange(estimateFilter, highest);
    return toEstimateFilter(
        Number(min) === 0 ? "" : min,
        Number(max) >= highest ? "" : max,
        estimateFilter.includes(NOT_ESTIMATED)
    );
}

function getPointsLabel(min: string, max: string) {
    if (min && max) return min === max ? `${min} pts` : `${min}–${max} pts`;
    if (min) return `From ${min} pts`;
    return max ? `Up to ${max} pts` : "";
}

function EstimateFilter({
    value,
    highest,
    onChange,
}: {
    value: string[];
    highest: number;
    onChange: (value: string[]) => void;
}) {
    const errorId = useId();
    // The field that was emptied while typing. It shows its end value again
    // when it loses focus.
    const [emptyField, setEmptyField] = useState<"min" | "max" | null>(null);
    const { min, max, shownMin, shownMax, isInvalid } = getPointsRange(value, highest);
    const isNotEstimated = value.includes(NOT_ESTIMATED);

    const applied = getPointsRange(withoutEndLimits(value, highest), highest);
    const selectedLabel = [
        getPointsLabel(applied.min, applied.max),
        isNotEstimated ? "Not estimated" : "",
    ].filter(Boolean).join(", ") || "All estimates";

    // The handles stay on the slider and never cross, whatever is typed.
    const maxHandle = Math.min(Number(shownMax), highest);
    const minHandle = Math.min(Number(shownMin), maxHandle);

    const changeMin = (nextMin: string) => {
        setEmptyField(nextMin ? null : "min");
        onChange(toEstimateFilter(nextMin, max, isNotEstimated));
    };
    const changeMax = (nextMax: string) => {
        setEmptyField(nextMax ? null : "max");
        onChange(toEstimateFilter(min, nextMax, isNotEstimated));
    };
    // Only digits, without zeros in front ("03").
    const toDigits = (text: string) => text.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
    const error = isInvalid && (
        <p id={errorId} className={styles.rangeError} role="alert">
            Min can't be higher than max.
        </p>
    );
    const fieldProps = {
        type: "text",
        inputMode: "numeric",
        maxLength: 5,
        "aria-invalid": isInvalid,
        "aria-describedby": isInvalid ? errorId : undefined,
        onBlur: () => setEmptyField(null),
    } as const;

    return (
        <FilterDropdown
            label="Estimate points"
            selectedLabel={selectedLabel}
            wrapSelectedLabel
            collapsedMessage={error}
        >
            <div className={styles.rangeFields}>
                <label>
                    Min
                    <input
                        {...fieldProps}
                        value={emptyField === "min" ? "" : shownMin}
                        onChange={(event) => changeMin(toDigits(event.target.value))}
                    />
                </label>
                <span className={styles.rangeDash} aria-hidden="true">–</span>
                <label>
                    Max
                    <input
                        {...fieldProps}
                        value={emptyField === "max" ? "" : shownMax}
                        onChange={(event) => changeMax(toDigits(event.target.value))}
                    />
                </label>
            </div>
            <div className={styles.slider}>
                <div className={styles.sliderLine}>
                    <div
                        className={styles.sliderRange}
                        style={{
                            left: `${(minHandle / highest) * 100}%`,
                            right: `${100 - (maxHandle / highest) * 100}%`,
                        }}
                    />
                </div>
                <input
                    type="range"
                    aria-label="Min points"
                    // At the right end Min is on top, so it can be dragged back.
                    className={minHandle === highest ? styles.topHandle : undefined}
                    min={0}
                    max={highest}
                    value={minHandle}
                    onChange={(event) =>
                        changeMin(String(Math.min(Number(event.target.value), maxHandle)))}
                />
                <input
                    type="range"
                    aria-label="Max points"
                    min={0}
                    max={highest}
                    value={maxHandle}
                    onChange={(event) =>
                        changeMax(String(Math.max(Number(event.target.value), minHandle)))}
                />
            </div>
            {error}
            <label className={styles.checkboxOption}>
                <input
                    type="checkbox"
                    checked={isNotEstimated}
                    onChange={() => onChange(toEstimateFilter(min, max, !isNotEstimated))}
                />
                Not estimated
            </label>
        </FilterDropdown>
    );
}

// The window exists only while it's open, so closing it throws the draft away.
export default function SprintPlanningFilters({ isOpen, ...props }: SprintPlanningFiltersProps) {
    return isOpen ? <FiltersWindow {...props} /> : null;
}

function FiltersWindow({
    variant,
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
}: Omit<SprintPlanningFiltersProps, "isOpen">) {
    const popoverRef = useRef<HTMLDivElement>(null);
    const [position, setPosition] = useState<CSSProperties | null>(null);
    // The choices in the window, which are used only after Apply.
    const [draftTypes, setDraftTypes] = useState(typeFilter);
    const [draftEstimate, setDraftEstimate] = useState(estimateFilter);
    const [draftPriorities, setDraftPriorities] = useState(priorityFilter);
    const [draftTeams, setDraftTeams] = useState(teamFilter);
    const [draftStatuses, setDraftStatuses] = useState(statusFilter);

    useLayoutEffect(() => {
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
    }, [anchorElement]);

    useEffect(() => {
        const handlePointerDown = (event: PointerEvent) => {
            if (!(event.target instanceof Node)) return;
            if (popoverRef.current?.contains(event.target)) return;
            if (anchorElement?.contains(event.target)) return;
            onClose();
        };

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") onClose();
        };

        document.addEventListener("pointerdown", handlePointerDown);
        document.addEventListener("keydown", handleKeyDown);
        return () => {
            document.removeEventListener("pointerdown", handlePointerDown);
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, [anchorElement, onClose]);

    if (!position) return null;

    // The right end of the slider.
    const highestEstimate = Math.max(1, ...estimateValues.map((estimate) => estimate ?? 0));
    const isOverview = variant === "overview";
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
                        value={draftTeams}
                        onChange={setDraftTeams}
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
                    value={draftTypes}
                    onChange={setDraftTypes}
                />
                <EstimateFilter
                    value={draftEstimate}
                    highest={highestEstimate}
                    onChange={setDraftEstimate}
                />
                <CheckboxFilter
                    label="Priority"
                    placeholder="All priorities"
                    options={[
                        { value: "HIGH", label: "High" },
                        { value: "MEDIUM", label: "Medium" },
                        { value: "LOW", label: "Low" },
                    ]}
                    value={draftPriorities}
                    onChange={setDraftPriorities}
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
                    value={draftStatuses}
                    onChange={setDraftStatuses}
                />
            </div>
            <div className={styles.filterActions}>
                <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                        setDraftTypes([]);
                        setDraftEstimate([]);
                        setDraftPriorities([]);
                        setDraftTeams([]);
                        setDraftStatuses([]);
                    }}
                >
                    Clear
                </Button>
                <Button
                    type="button"
                    disabled={getPointsRange(draftEstimate, highestEstimate).isInvalid}
                    onClick={() => {
                        onTypeFilterChange(draftTypes);
                        onEstimateFilterChange(withoutEndLimits(draftEstimate, highestEstimate));
                        onPriorityFilterChange(draftPriorities);
                        if (!isOverview) onTeamFilterChange?.(draftTeams);
                        onStatusFilterChange(draftStatuses);
                        onClose();
                    }}
                >
                    Apply
                </Button>
            </div>
        </div>,
        document.body
    );
}
