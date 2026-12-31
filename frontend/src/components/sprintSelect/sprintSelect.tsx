import { useEffect, useRef, useState } from "react";

import { formatSprintDate } from "../../features/sprintPlanning/sprintPlanningUtils";
import type { ApiSprint } from "../../features/sprintPlanning/sprintPlanningTypes";
import styles from "./sprintSelect.module.css";

interface SprintSelectProps<TValue extends number | null> {
    id: string;
    label: string;
    sprints: ApiSprint[];
    value: number | null;
    // Text of the button when the value isn't one of the sprints.
    placeholder: string;
    // Adds a first option with this text, which selects null.
    emptyOptionLabel?: null extends TValue ? string : never;
    disabled?: boolean;
    fullWidth?: boolean;
    describedBy?: string;
    onChange: (sprintId: TValue) => void;
}

export default function SprintSelect<TValue extends number | null = number>({
    id,
    label,
    sprints,
    value,
    placeholder,
    emptyOptionLabel,
    disabled = false,
    fullWidth = false,
    describedBy,
    onChange,
}: SprintSelectProps<TValue>) {
    const [isOpen, setIsOpen] = useState(false);
    const [search, setSearch] = useState("");
    const pickerRef = useRef<HTMLDivElement>(null);
    const menuRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handlePointerDown = (event: MouseEvent) => {
            if (!pickerRef.current?.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };
        document.addEventListener("mousedown", handlePointerDown);
        return () => document.removeEventListener("mousedown", handlePointerDown);
    }, []);

    // Inside a dialog that scrolls, the menu can open below the visible part.
    useEffect(() => {
        if (isOpen) menuRef.current?.scrollIntoView?.({ block: "nearest" });
    }, [isOpen]);

    // Open the list scrolled to the selected sprint.
    useEffect(() => {
        const selected = isOpen
            ? menuRef.current?.querySelector<HTMLElement>('[aria-selected="true"]')
            : null;
        const list = selected?.parentElement;
        if (selected && list) list.scrollTop = selected.offsetTop - list.offsetTop;
    }, [isOpen]);
    const searchText = search.trim().toLowerCase();
    const filteredSprints = sprints.filter((sprint) =>
        sprint.name.toLowerCase().includes(searchText)
    );
    const showEmptyOption =
        emptyOptionLabel !== undefined
        && emptyOptionLabel.toLowerCase().includes(searchText);
    const selectedName =
        sprints.find((sprint) => sprint.id === value)?.name ?? placeholder;

    const select = (sprintId: number | null) => {
        onChange(sprintId as TValue);
        setIsOpen(false);
        setSearch("");
    };

    return (
        <div
            className={`${styles.sprintPicker} ${fullWidth ? styles.fullWidth : ""}`}
            ref={pickerRef}
        >
            <button
                type="button"
                id={id}
                className={styles.sprintPickerButton}
                role="combobox"
                aria-label={label}
                aria-haspopup="listbox"
                aria-expanded={isOpen}
                aria-describedby={describedBy}
                disabled={disabled}
                onClick={() => {
                    setIsOpen((open) => !open);
                    setSearch("");
                }}
            >
                <span className={styles.sprintPickerName} title={selectedName || undefined}>
                    {selectedName}
                </span>
                <span className={styles.sprintPickerChevron} aria-hidden="true" />
            </button>
            {isOpen && (
                <div className={styles.sprintPickerMenu} ref={menuRef}>
                    <input
                        type="search"
                        className={styles.sprintSearch}
                        placeholder="Search sprints..."
                        aria-label="Search sprints"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        onKeyDown={(event) => {
                            // Enter would submit the form around the select.
                            if (event.key === "Enter") event.preventDefault();
                        }}
                        autoFocus
                    />
                    <div className={styles.sprintOptions} role="listbox" aria-label="Sprints">
                        {showEmptyOption && (
                            <button
                                type="button"
                                role="option"
                                aria-selected={value === null}
                                className={value === null
                                    ? styles.sprintOptionSelected
                                    : styles.sprintOption}
                                onClick={() => select(null)}
                            >
                                {emptyOptionLabel}
                            </button>
                        )}
                        {filteredSprints.map((sprint) => (
                            <button
                                key={sprint.id}
                                type="button"
                                role="option"
                                aria-selected={sprint.id === value}
                                className={sprint.id === value
                                    ? styles.sprintOptionSelected
                                    : styles.sprintOption}
                                onClick={() => select(sprint.id)}
                            >
                                {sprint.name}
                                <span className={styles.sprintOptionDates}>
                                    {formatSprintDate(sprint.start_date)} –{" "}
                                    {formatSprintDate(sprint.end_date)}
                                </span>
                            </button>
                        ))}
                        {filteredSprints.length === 0 && !showEmptyOption && (
                            <p className={styles.noSprintResults}>No sprints found</p>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
