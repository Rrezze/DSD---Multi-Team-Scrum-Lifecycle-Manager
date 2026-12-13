
/**
 * Team Details Component
 *
 * Displays the selected team's information, total capacity,
 * member list, team actions and developer drop zone.
 */

import { useLayoutEffect, useRef, useState } from "react";
import { useDroppable } from "@dnd-kit/core";
import { EditIcon, TrashIcon, ArrowDownIcon } from "../../../../components/icons/Icons";

import type { Team } from "../../teamsTypes";
import { formatAvailability } from "../../teamsAvailability";
import styles from "./teamDetails.module.css";

interface TeamDetailsProps {
    team: Team | null;
    onEditTeam: (team: Team) => void;
    onDeleteTeam: (team: Team) => void;
    onRemoveMember: (teamId: number, userId: number) => void;
    onAddMembers: (team: Team) => void;
    // Opens the Refine Capacity dialog (EM only, so not in read-only mode).
    onRefineCapacity?: (team: Team) => void;
    // Each member's availability in the sprint, in % (TEAM-8).
    availability?: Map<number, number>;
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
    onRefineCapacity,
    availability,
    readOnly = false,
}: TeamDetailsProps) {
    // Controls the visibility of the three-dot actions menu.
    const [menuOpen, setMenuOpen] = useState(false);


    // Long descriptions are cut to two lines; "Show more" shows the rest
    // (the members table below scrolls if there isn't enough room).
    const descriptionRef = useRef<HTMLParagraphElement>(null);
    const [expandedTeamId, setExpandedTeamId] = useState<number | null>(null);
    const [isDescriptionLong, setIsDescriptionLong] = useState(false);
    const showFullDescription = team !== null && expandedTeamId === team.id;

    useLayoutEffect(() => {
        if (showFullDescription) return;
        const element = descriptionRef.current;
        setIsDescriptionLong(
            element !== null && element.scrollHeight > element.clientHeight + 1
        );
    }, [team?.id, team?.description, showFullDescription]);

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

    const isRefined =
        team.refinedCapacityPoints !== null
        && team.refinedCapacityPoints !== undefined;

    const capacity = (
        <span className={styles.capacity}>
            <span className={styles.capacityLabel}>Capacity:</span>
            <strong className={styles.capacityValue}>
                {`${team.capacityPoints ?? 0} PTS`}
            </strong>
            {isRefined && (
                <span
                    className={styles.refinedTag}
                    title={`Calculated: ${team.calculatedCapacityPoints ?? 0} PTS`}
                >
                    Refined
                </span>
            )}
            {!readOnly && onRefineCapacity && (
                <button
                    type="button"
                    className={styles.refineButton}
                    onClick={() => onRefineCapacity(team)}
                    aria-label="Refine team capacity"
                    title="Refine team capacity"
                >
                    <EditIcon size={16} />
                </button>
            )}
        </span>
    );

    return (
        <section className={styles.teamDetails}>
            {/* Selected team heading */}
            <div className={styles.teamHeader}>
                <div className={styles.teamHeading}>
                    <h2>{team.name}</h2>
                    {team.description && (
                        <p
                            ref={descriptionRef}
                            className={
                                showFullDescription
                                    ? styles.descriptionFull
                                    : styles.descriptionClamped
                            }
                        >
                            {team.description}
                        </p>
                    )}
                    {(isDescriptionLong || showFullDescription) && (
                        <button
                            type="button"
                            className={styles.descriptionToggle}
                            onClick={() =>
                                setExpandedTeamId(showFullDescription ? null : team.id)
                            }
                        >
                            {showFullDescription ? "Show less" : "Show more"}
                        </button>
                    )}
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
                                    <EditIcon />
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
                                    <TrashIcon />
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
                            <span>AVAILABILITY</span>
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
                                {member.role === "SCRUM_MASTER" ? "SCRUM MASTER" : member.user.role}
                            </span>

                            {/* Member availability in this sprint */}
                            <span className={styles.memberAvailability}>
                                {formatAvailability(availability, member.user.id)}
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
                        <ArrowDownIcon size={16} />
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
