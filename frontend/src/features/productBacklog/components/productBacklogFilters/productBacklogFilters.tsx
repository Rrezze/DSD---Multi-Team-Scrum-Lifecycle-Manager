import { useId, useState } from "react";

import { CloseIcon, SearchIcon } from "../../../../components/icons/Icons";
import type { ApiTeam } from "../../../teams/teamsTypes";
import filterStyles from "../../../sprintPlanning/components/sprintPlanningFilters/sprintPlanningFilters.module.css";
import styles from "../../productBacklog.module.css";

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
    disabled = false,
}: {
    label: string;
    options: CheckboxFilterOption[];
    placeholder: string;
    value: string[];
    onChange: (value: string[]) => void;
    disabled?: boolean;
}) {
    const [isExpanded, setIsExpanded] = useState(false);
    const optionsId = useId();
    const selectedLabel = value.length === 1
        ? options.find((option) => option.value === value[0])?.label ?? value[0]
        : value.length > 1
            ? `${value.length} selected`
            : placeholder;

    return (
        <div
            className={`${filterStyles.filterDropdown} ${styles.filterGroup}`}
        >
            <button
                type="button"
                className={filterStyles.dropdownTrigger}
                aria-label={label}
                aria-expanded={isExpanded}
                aria-controls={optionsId}
                disabled={disabled}
                onClick={() => setIsExpanded((expanded) => !expanded)}
            >
                <span className={filterStyles.dropdownLabel}>{label}</span>
                <span
                    className={filterStyles.dropdownValue}
                    title={selectedLabel}
                >
                    {selectedLabel}
                </span>
                <span
                    className={filterStyles.dropdownChevron}
                    aria-hidden="true"
                />
            </button>
            {isExpanded && (
                <fieldset
                    id={optionsId}
                    className={`${filterStyles.dropdownOptions} ${styles.filterOptions}`}
                    aria-label={label}
                >
                    {options.map((option) => (
                        <label
                            className={`${filterStyles.checkboxOption} ${styles.optionRow}`}
                            key={option.value}
                        >
                            <input
                                type="checkbox"
                                checked={value.includes(option.value)}
                                onChange={() => onChange(
                                    value.includes(option.value)
                                        ? value.filter(
                                            (selected) =>
                                                selected !== option.value
                                        )
                                        : [...value, option.value]
                                )}
                            />
                            <span
                                className={styles.optionLabel}
                                title={option.label}
                            >
                                {option.label}
                            </span>
                        </label>
                    ))}
                </fieldset>
            )}
        </div>
    );
}

interface ProductBacklogFiltersProps {
    searchTerm: string;
    selectedType: string[];
    selectedStatus: string[];
    selectedPriorityLevel: string[];
    selectedTeam: string[];
    teams: ApiTeam[];
    isLoadingTeams: boolean;
    teamFetchError: string;
    onSearchTermChange: (value: string) => void;
    onTypeChange: (value: string[]) => void;
    onStatusChange: (value: string[]) => void;
    onPriorityLevelChange: (value: string[]) => void;
    onTeamChange: (value: string[]) => void;
}

export default function ProductBacklogFilters({
    searchTerm,
    selectedType,
    selectedStatus,
    selectedPriorityLevel,
    selectedTeam,
    teams,
    isLoadingTeams,
    teamFetchError,
    onSearchTermChange,
    onTypeChange,
    onStatusChange,
    onPriorityLevelChange,
    onTeamChange,
}: ProductBacklogFiltersProps) {
    return (
        <div className={styles.toolbarContainer}>
            <div className={styles.searchContainer}>
                <span className={styles.searchIcon} aria-hidden="true">
                    <SearchIcon size={16} />
                </span>
                <input
                    type="text"
                    className={styles.searchInput}
                    placeholder="Search tickets by title or description..."
                    value={searchTerm}
                    onChange={(event) => onSearchTermChange(event.target.value)}
                    aria-label="Search tickets by title or description"
                />
                {searchTerm && (
                    <button
                        type="button"
                        className={styles.clearSearchButton}
                        onClick={() => onSearchTermChange("")}
                        aria-label="Clear search"
                    >
                        <CloseIcon size={16} />
                    </button>
                )}
            </div>

            <div className={styles.filterContainer}>
                <CheckboxFilter
                    label="Ticket Type"
                    placeholder="All types"
                    options={[
                        { value: "EPIC", label: "Epic" },
                        { value: "STORY", label: "Story" },
                        { value: "TASK", label: "Task" },
                        { value: "BUG", label: "Bug" },
                    ]}
                    value={selectedType}
                    onChange={onTypeChange}
                />
                <CheckboxFilter
                    label="Status"
                    placeholder="All statuses"
                    options={[
                        { value: "TODO", label: "To Do" },
                        { value: "IN_PROGRESS", label: "In Progress" },
                        { value: "WAITING_FOR_QA", label: "Waiting for QA" },
                        { value: "IN_QA", label: "In QA" },
                        { value: "DONE", label: "Done" },
                    ]}
                    value={selectedStatus}
                    onChange={onStatusChange}
                />
                <CheckboxFilter
                    label="Priority"
                    placeholder="All priorities"
                    options={[
                        { value: "HIGH", label: "High" },
                        { value: "MEDIUM", label: "Medium" },
                        { value: "LOW", label: "Low" },
                    ]}
                    value={selectedPriorityLevel}
                    onChange={onPriorityLevelChange}
                />
                <CheckboxFilter
                    label="Team"
                    placeholder="All teams"
                    options={[
                        { value: "none", label: "Unassigned" },
                        ...teams
                            .filter((team) => team.is_active)
                            .map((team) => ({
                                value: String(team.id),
                                label: team.name,
                            })),
                    ]}
                    value={selectedTeam}
                    onChange={onTeamChange}
                    disabled={isLoadingTeams || Boolean(teamFetchError)}
                />
            </div>
        </div>
    );
}
