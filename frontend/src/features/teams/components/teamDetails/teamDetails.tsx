
/**
 * Team Details Component
 *
 * Displays the selected team's information, total capacity,
 * member list, team actions and developer drop zone.
 */

import { useState } from "react";
import { useDroppable } from "@dnd-kit/core";

import type { Team } from "../../teamsTypes";
import styles from "./teamDetails.module.css";

interface TeamDetailsProps {
    team: Team | null;
    onEditTeam: (team: Team) => void;
    onDeleteTeam: (team: Team) => void;
    onRemoveMember: (teamId: number, userId: number) => void;
    onAddMembers: (team: Team) => void;
    readOnly?: boolean;
}


/**
 * Generate initials for a developer's avatar.
 */
function getMemberInitials(name: string): string {
    return name
        .trim()
        .split(/\s+/)
        .map((part) => part[0])
        .slice(0, 2)
        .join("")
        .toUpperCase();
}

export default function TeamDetails({
    team,
    onEditTeam,
    onDeleteTeam,
    onRemoveMember,
    onAddMembers,
    readOnly = false,
}: TeamDetailsProps) {
    // Controls the visibility of the three-dot actions menu.
    const [menuOpen, setMenuOpen] = useState(false);

    // Register the developer drop zone with the drag-and-drop system.
    const { setNodeRef, isOver } = useDroppable({
        id: "team-drop-zone",
        disabled: readOnly,
    });

    if (!team) {
        return (
            <section className={styles.teamDetails}>
                <div className={styles.emptyState}>
                    <h2>No team selected</h2>
                    <p>Select a team to view its members and capacity.</p>
                </div>
            </section>
        );

    }

        const capacity = (
        <span className={styles.capacity}>
            <span className={styles.capacityLabel}>Capacity:</span>
            <strong className={styles.capacityValue}>
                {`${team.capacityPoints ?? 0} PTS`}
            </strong>
        </span>
    );

    return (
        <section className={styles.teamDetails}>
            {/* Selected team heading */}
            <div className={styles.teamHeader}>
                <div className={styles.teamHeading}>
                    <h2>{team.name}</h2>
                    {team.description && <p>{team.description}</p>}
                </div>

                {/* Read-only: capacity next to the name. Otherwise: team actions. */}
                {readOnly ? capacity : (
                    <div className={styles.menuContainer}>
                        <button
                            type="button"
                            className={styles.menuButton}
                            onClick={() => setMenuOpen((open) => !open)}
                            aria-label="Team actions"
                            aria-expanded={menuOpen}
                            aria-haspopup="true"
                        >
                            <span aria-hidden="true">•••</span>
                        </button>

                        {menuOpen && (
                            <div className={styles.actionMenu}>
                                <button
                                    type="button"
                                    className={styles.iconAction}
                                    onClick={() => {
                                        setMenuOpen(false);
                                        onEditTeam(team);
                                    }}
                                    aria-label="Edit team"
                                    title="Edit team"
                                >
                                    <svg
                                        viewBox="0 0 24 24"
                                        fill="none"
                                        stroke="currentColor"
                                        strokeWidth="1.9"
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        aria-hidden="true"
                                    >
                                        <path d="M12 20h9" />
                                        <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z" />
                                    </svg>
                                </button>

                                <button
                                    type="button"
                                    className={`${styles.iconAction} ${styles.deleteAction}`}
                                    onClick={() => {
                                        setMenuOpen(false);
                                        onDeleteTeam(team);
                                    }}
                                    aria-label="Delete team"
                                    title="Delete team"
                                >
                                    <svg
                                        viewBox="0 0 24 24"
                                        fill="none"
                                        stroke="currentColor"
                                        strokeWidth="1.9"
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        aria-hidden="true"
                                    >
                                        <path d="M3 6h18" />
                                        <path d="M8 6V4h8v2" />
                                        <path d="m19 6-1 14H6L5 6" />
                                        <path d="M10 11v5M14 11v5" />
                                    </svg>
                                </button>
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* Add Members and team capacity */}
            {!readOnly && (
                <div className={styles.teamToolbar}>
                    <button
                        type="button"
                        className={styles.addMembersButton}
                        onClick={() => onAddMembers(team)}
                        title="Use drag and drop to add developers"
                    >
                        + Add Members
                    </button>

                    {capacity}
                </div>
            )}

            {/* Team members */}
            <div className={styles.membersSection}>
                {team.members.length > 0 ? (
                    <div className={styles.membersTable}>
                        <div className={styles.tableHeader}>
                            <span>MEMBER</span>
                            <span>ROLE</span>
                            <span />
                        </div>


                    {team.members.map((member) => (
                        <div
                            className={styles.memberRow}
                            key={member.user.id}
                        >
                            {/* Member name and avatar */}
                            <div className={styles.memberIdentity}>
                                <div className={styles.memberAvatar}>
                                    {getMemberInitials(member.user.name)}
                                </div>

                                <span className={styles.memberName}>
                                    {member.user.name}
                                </span>
                            </div>

                            {/* Member role */}
                            <span className={styles.memberRole}>
                                {member.user.role}
                            </span>

                            {/* Remove member action */}
                            {!readOnly && (
                                <button
                                    type="button"
                                    className={styles.removeMemberButton}
                                    onClick={() =>
                                        onRemoveMember(team.id, member.user.id)
                                    }
                                    aria-label={`Remove ${member.user.name} from ${team.name}`}
                                    title="Remove member"
                                >
                                    ×
                                </button>
                            )}
                        </div>
                    ))}

                    </div>
                ) : (
                    <p className={styles.emptyMembers}>
                        No members assigned to this team yet.
                    </p>
                )}
            </div>

            {/* Developer drop zone */}
            {!readOnly && (
                <div
                    ref={setNodeRef}
                    className={`${styles.dropZone} ${
                        isOver ? styles.dropZoneActive : ""
                    }`}
                >
                    <span className={styles.dropIcon} aria-hidden="true">
                        ↓
                    </span>

                    <span>
                        {isOver
                            ? "Release to add developer to team"
                            : "Drop developers here to add to team"}
                    </span>
                </div>
            )}
        </section>
    );
}
