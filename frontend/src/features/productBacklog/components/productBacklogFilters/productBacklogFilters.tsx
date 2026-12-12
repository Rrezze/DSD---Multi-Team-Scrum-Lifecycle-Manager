import { CloseIcon, SearchIcon } from "../../../../components/icons/Icons";
import type { ApiTeam } from "../../../teams/teamsTypes";
import type { PriorityLevel } from "../../productBacklogTypes";
import styles from "../../productBacklog.module.css";

interface ProductBacklogFiltersProps {
    searchTerm: string;
    selectedType: string;
    selectedStatus: string;
    selectedPriorityLevel: PriorityLevel | "";
    selectedTeam: string;
    teams: ApiTeam[];
    isLoadingTeams: boolean;
    teamFetchError: string;
    onSearchTermChange: (value: string) => void;
    onTypeChange: (value: string) => void;
    onStatusChange: (value: string) => void;
    onPriorityLevelChange: (value: PriorityLevel | "") => void;
    onTeamChange: (value: string) => void;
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
                <div className={styles.filterGroup}>
                    <label htmlFor="ticket-type-filter">Ticket Type</label>
                    <select
                        id="ticket-type-filter"
                        value={selectedType}
                        onChange={(event) => onTypeChange(event.target.value)}
                    >
                        <option value="">All Types</option>
                        <option value="EPIC">Epic</option>
                        <option value="STORY">Story</option>
                        <option value="TASK">Task</option>
                        <option value="BUG">Bug</option>
                    </select>
                </div>

                <div className={styles.filterGroup}>
                    <label htmlFor="ticket-status-filter">Status</label>
                    <select
                        id="ticket-status-filter"
                        value={selectedStatus}
                        onChange={(event) => onStatusChange(event.target.value)}
                    >
                        <option value="">All Statuses</option>
                        <option value="TODO">To Do</option>
                        <option value="IN_PROGRESS">In Progress</option>
                        <option value="WAITING_FOR_QA">Waiting for QA</option>
                        <option value="IN_QA">In QA</option>
                        <option value="DONE">Done</option>
                    </select>
                </div>

                <div className={styles.filterGroup}>
                    <label htmlFor="ticket-priority-level-filter">Priority</label>
                    <select
                        id="ticket-priority-level-filter"
                        value={selectedPriorityLevel}
                        onChange={(event) =>
                            onPriorityLevelChange(
                                event.target.value as PriorityLevel | ""
                            )
                        }
                    >
                        <option value="">All</option>
                        <option value="HIGH">High</option>
                        <option value="MEDIUM">Medium</option>
                        <option value="LOW">Low</option>
                    </select>
                </div>

                <div className={styles.filterGroup}>
                    <label htmlFor="ticket-team-filter">Team</label>
                    <select
                        id="ticket-team-filter"
                        value={selectedTeam}
                        onChange={(event) => onTeamChange(event.target.value)}
                        disabled={isLoadingTeams || Boolean(teamFetchError)}
                    >
                        <option value="">All Teams</option>
                        <option value="none">Unassigned</option>
                        {teams.filter((team) => team.is_active).map((team) => (
                            <option key={team.id} value={String(team.id)}>
                                {team.name}
                            </option>
                        ))}
                    </select>
                </div>
            </div>
        </div>
    );
}
