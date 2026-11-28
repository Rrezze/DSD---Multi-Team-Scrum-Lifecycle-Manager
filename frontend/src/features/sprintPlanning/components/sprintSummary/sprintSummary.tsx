import { useEffect, useRef, useState } from "react";

import type { PlanningTeam, SprintDraft } from "../../sprintPlanningTypes";
import {
    formatSprintDate,
    getSprintDurationDays,
    getSprintStatus,
} from "../../sprintPlanningUtils";
import styles from "./sprintSummary.module.css";

interface SprintSummaryProps {
    sprint: SprintDraft;
    teams: PlanningTeam[];
    selectedTeamId: number | null;
    selectedTeamPoints: number;
    teamCapacity: number | null;
    onTeamChange: (teamId: number | null) => void;
}

export function SprintSummary({
    sprint,
    teams,
    selectedTeamId,
    selectedTeamPoints,
    teamCapacity,
    onTeamChange,
}: SprintSummaryProps) {
    const workloadPercent = teamCapacity
        ? Math.min((selectedTeamPoints / teamCapacity) * 100, 100)
        : 0;
    const sprintDuration = getSprintDurationDays(sprint);
    const durationLabel = sprintDuration % 7 === 0
        ? `${sprintDuration / 7} ${sprintDuration / 7 === 1 ? "week" : "weeks"}`
        : `${sprintDuration} days`;
    const sprintStatus = getSprintStatus(sprint);
    const [isTeamPickerOpen, setIsTeamPickerOpen] = useState(false);
    const [teamSearch, setTeamSearch] = useState("");
    const teamPickerRef = useRef<HTMLDivElement>(null);
    const filteredTeams = teams.filter((team) =>
        team.name.toLowerCase().includes(teamSearch.trim().toLowerCase())
    );

    useEffect(() => {
        const handlePointerDown = (event: MouseEvent) => {
            if (!teamPickerRef.current?.contains(event.target as Node)) {
                setIsTeamPickerOpen(false);
            }
        };
        document.addEventListener("mousedown", handlePointerDown);
        return () => document.removeEventListener("mousedown", handlePointerDown);
    }, []);

    return (
        <section className={styles.summary} aria-label="Sprint details">
            <div className={styles.sprintDates}>
                <span className={styles.calendarIcon} aria-hidden="true">▦</span>
                <div>
                    <strong>
                        {formatSprintDate(sprint.startDate)} – {formatSprintDate(sprint.endDate)}
                    </strong>
                    <span>{durationLabel} · {sprintStatus}</span>
                </div>
            </div>
            <div className={styles.workload}>
                <div className={styles.summaryLabel}>
                    <span>Team workload</span>
                    <strong>{selectedTeamPoints} / {teamCapacity ?? "—"} pts</strong>
                </div>
                <div
                    className={styles.progressTrack}
                    role="progressbar"
                    aria-label="Selected team planned workload"
                    aria-valuemin={0}
                    aria-valuemax={teamCapacity ?? Math.max(selectedTeamPoints, 1)}
                    aria-valuenow={selectedTeamPoints}
                >
                    <span style={{ width: `${workloadPercent}%` }} />
                </div>
            </div>
            <div className={styles.teamSelect} ref={teamPickerRef}>
                <label id="team-picker-label">Planning team</label>
                <button
                    type="button"
                    className={styles.teamPickerButton}
                    role="combobox"
                    aria-labelledby="team-picker-label"
                    aria-haspopup="listbox"
                    aria-expanded={isTeamPickerOpen}
                    onClick={() => {
                        setIsTeamPickerOpen((open) => !open);
                        setTeamSearch("");
                    }}
                >
                    {teams.find((team) => team.id === selectedTeamId)?.name ?? "Select a team"}
                    <span className={styles.teamPickerChevron} aria-hidden="true" />
                </button>
                {isTeamPickerOpen && (
                    <div className={styles.teamPickerMenu}>
                        <input
                            type="search"
                            className={styles.teamSearch}
                            placeholder="Search teams..."
                            aria-label="Search teams"
                            value={teamSearch}
                            onChange={(event) => setTeamSearch(event.target.value)}
                            autoFocus
                        />
                        <div className={styles.teamOptions} role="listbox" aria-label="Teams">
                            <button
                                type="button"
                                role="option"
                                aria-selected={selectedTeamId === null}
                                className={selectedTeamId === null
                                    ? styles.teamOptionSelected
                                    : styles.teamOption}
                                onClick={() => {
                                    onTeamChange(null);
                                    setIsTeamPickerOpen(false);
                                    setTeamSearch("");
                                }}
                            >
                                Select a team
                            </button>
                            {filteredTeams.map((team) => (
                                <button
                                    key={team.id}
                                    type="button"
                                    role="option"
                                    aria-selected={team.id === selectedTeamId}
                                    className={team.id === selectedTeamId
                                        ? styles.teamOptionSelected
                                        : styles.teamOption}
                                    onClick={() => {
                                        onTeamChange(team.id);
                                        setIsTeamPickerOpen(false);
                                        setTeamSearch("");
                                    }}
                                >
                                    {team.name}
                                </button>
                            ))}
                            {filteredTeams.length === 0 && (
                                <p className={styles.noTeamResults}>No teams found</p>
                            )}
                        </div>
                    </div>
                )}
            </div>
        </section>
    );
}
