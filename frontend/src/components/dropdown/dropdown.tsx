import { useEffect, useId, useRef, useState } from "react";

import styles from "./dropdown.module.css";

export interface DropdownOption {
    value: string;
    label: string;
}

interface DropdownCommonProps {
    label: string;
    options: DropdownOption[];
    placeholder: string;
    disabled?: boolean;
    className?: string;
    multiple?: boolean;
    value: string[];
    onChange: (value: string[]) => void;
}

type DropdownProps = DropdownCommonProps;

export default function Dropdown(props: DropdownProps) {
    const {
        label,
        options,
        placeholder,
        multiple = false,
        value,
        onChange,
        disabled = false,
        className,
    } = props;
    const [isExpanded, setIsExpanded] = useState(false);
    const dropdownRef = useRef<HTMLDivElement>(null);
    const optionsId = useId();
    const selectedLabel = value.length === 1
        ? options.find(
            (option) => option.value === value[0]
        )?.label ?? value[0]
        : value.length > 1
            ? `${value.length} selected`
            : placeholder;

    const handleOptionChange = (optionValue: string) => {
        if (multiple) {
            onChange(
                value.includes(optionValue)
                    ? value.filter(
                        (selected) => selected !== optionValue
                    )
                    : [...value, optionValue]
            );
            return;
        }

        onChange(optionValue ? [optionValue] : []);
        setIsExpanded(false);
    };

    useEffect(() => {
        if (!isExpanded) return;

        const handlePointerDown = (event: PointerEvent) => {
            if (
                event.target instanceof Node &&
                !dropdownRef.current?.contains(event.target)
            ) {
                setIsExpanded(false);
            }
        };
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                // Only the options close, not also the ticket drawer.
                event.preventDefault();
                setIsExpanded(false);
            }
        };

        document.addEventListener("pointerdown", handlePointerDown);
        document.addEventListener("keydown", handleKeyDown);

        return () => {
            document.removeEventListener("pointerdown", handlePointerDown);
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, [isExpanded]);

    return (
        <div
            ref={dropdownRef}
            className={[styles.filterDropdown, className]
                .filter(Boolean)
                .join(" ")}
        >
            <button
                type="button"
                className={styles.dropdownTrigger}
                aria-label={label}
                aria-expanded={isExpanded}
                aria-controls={optionsId}
                disabled={disabled}
                onClick={() => setIsExpanded((expanded) => !expanded)}
            >
                <span className={styles.dropdownLabel}>{label}</span>
                <span
                    className={styles.dropdownValue}
                    title={selectedLabel}
                >
                    {selectedLabel}
                </span>
                <span
                    className={styles.dropdownChevron}
                    aria-hidden="true"
                />
            </button>
            {isExpanded && (
                <fieldset
                    id={optionsId}
                    className={styles.dropdownOptions}
                    aria-label={label}
                >
                    {options.map((option) =>
                        multiple ? (
                            <label
                                className={styles.checkboxOption}
                                key={option.value}
                            >
                                <input
                                    type="checkbox"
                                    checked={value.includes(option.value)}
                                    onChange={() =>
                                        handleOptionChange(option.value)
                                    }
                                />
                                <span
                                    className={styles.optionLabel}
                                    title={option.label}
                                >
                                    {option.label}
                                </span>
                            </label>
                        ) : (
                            <button
                                type="button"
                                className={styles.optionButton}
                                key={option.value}
                                onClick={() =>
                                    handleOptionChange(option.value)
                                }
                            >
                                <span
                                    className={styles.optionLabel}
                                    title={option.label}
                                >
                                    {option.label}
                                </span>
                            </button>
                        )
                    )}
                </fieldset>
            )}
        </div>
    );
}
