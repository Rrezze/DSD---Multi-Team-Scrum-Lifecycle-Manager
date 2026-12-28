import { useMemo } from "react";
import {
    PRIORITY_LEVEL_OPTIONS,
    TICKET_STATUS_OPTIONS,
    TICKET_TYPE_OPTIONS,
} from "../../productBacklogUtils";
import Dropdown from "../../../../components/dropdown/dropdown";
import { CloseIcon, SearchIcon } from "../../../../components/icons/Icons";
import type { ApiTeam } from "../../../teams/teamsTypes";
import styles from "../../productBacklog.module.css";

interface ProductBacklogFiltersProps {
    archiveMode: boolean;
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
    archiveMode,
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

    // Avoid rebuilding team dropdown options on every component's re-render (e.g for every character of the search bar)
    const teamOptions = useMemo(
        () => [
            { value: "none", label: "Unassigned" },
            ...teams
                .filter((team) => team.is_active)
                .map((team) => ({
                    value: String(team.id),
                    label: team.name,
                })),
        ],
        [teams]
    );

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
                <Dropdown
                    multiple
                    label="Ticket Type"
                    placeholder="All types"
                    options={TICKET_TYPE_OPTIONS}
                    value={selectedType}
                    onChange={onTypeChange}
                    className={styles.filterGroup}
                />
                {!archiveMode && (
                    <Dropdown
                        multiple
                        label="Status"
                        placeholder="All statuses"
                        options={TICKET_STATUS_OPTIONS}
                        value={selectedStatus}
                        onChange={onStatusChange}
                        className={styles.filterGroup}
                    />
                )}
                <Dropdown
                    multiple
                    label="Priority"
                    placeholder="All priorities"
                    options={PRIORITY_LEVEL_OPTIONS}
                    value={selectedPriorityLevel}
                    onChange={onPriorityLevelChange}
                    className={styles.filterGroup}
                />
                <Dropdown
                    multiple
                    label="Team"
                    placeholder="All teams"
                    options={teamOptions}
                    value={selectedTeam}
                    onChange={onTeamChange}
                    disabled={isLoadingTeams || Boolean(teamFetchError)}
                    className={styles.filterGroup}
                />
            </div>
        </div>
    );
}
