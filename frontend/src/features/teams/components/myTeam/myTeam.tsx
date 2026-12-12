/**
 * My Team Component
 *
 * Shown to developers instead of "Not in a Team": the team the
 * logged-in developer belongs to in the selected sprint, with its
 * capacity and members. Uses the same table as Team Details.
 */

import type { KeyboardEvent } from "react";
import type { Team } from "../../teamsTypes";
import { formatAvailability } from "../../teamsAvailability";
import detailStyles from "../teamDetails/teamDetails.module.css";
import styles from "./myTeam.module.css";
import Button from "../../../../components/button/Button";

interface MyTeamProps {
    team: Team | null;
    currentUserId: number;
    // Each member's availability in the sprint, in % (TEAM-8).
    availability?: Map<number, number>;
    // False in finished sprints: the Scrum Master can't change there.
    canChangeScrumMaster?: boolean;
    // Make yourself Scrum Master (true) or step down (false), ROL-3.
    onSetScrumMaster?: (membershipId: number, isScrumMaster: boolean) => void;
    // Set only for the Scrum Master: clicking a member opens View User,
    // where the SM can manage their unavailability.
    onMemberClick?: (userId: number) => void;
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

export default function MyTeam({
    team,
    currentUserId,
    availability,
    canChangeScrumMaster = false,
    onSetScrumMaster,
    onMemberClick,
}: MyTeamProps) {
    // The developer's own membership, and whether the team has a Scrum Master.
    const me = team?.members.find((member) => member.user.id === currentUserId);
    const iAmScrumMaster = me?.role === "SCRUM_MASTER";
    const scrumMaster = team?.members.find((member) => member.role === "SCRUM_MASTER");
    const teamHasScrumMaster = team?.members.some(
        (member) => member.role === "SCRUM_MASTER"
    ) ?? false;
    const showScrumMasterButton =
        canChangeScrumMaster
        && onSetScrumMaster !== undefined
        && me?.membershipId !== undefined
        && (iAmScrumMaster || !teamHasScrumMaster);

    // Enter or Space opens the member, like the rows of the Users table.
    const handleRowKeyDown = (event: KeyboardEvent<HTMLDivElement>, userId: number) => {
        if (event.target !== event.currentTarget) return;
        if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            onMemberClick?.(userId);
        }
    };
    return (
        <section className={styles.myTeam} aria-label="My Team">
            <div className={styles.header}>
                <h2>{team ? "My Team -" : "My Team"}</h2>

                {team && (
                    <>
                        <h2 className={styles.teamName} title={team.name}>
                            {team.name}
                        </h2>

                        <span className={`${detailStyles.capacity} ${styles.capacity}`}>
                            <span className={detailStyles.capacityLabel}>Capacity:</span>
                            <strong className={detailStyles.capacityValue}>
                                {`${team.capacityPoints ?? 0} PTS`}
                            </strong>
                        </span>
                    </>
                )}
            </div>
            {/* Who is Scrum Master in this sprint (ROL-3); a developer
                takes or leaves the role for their own team. */}
            {team && (
                <div className={styles.scrumMasterRow}>
                    <span className={styles.scrumMasterLabel}>
                        Scrum Master:
                        {/* A long name is cut with "...", the tooltip shows all of it. */}
                        <strong
                            className={styles.scrumMasterName}
                            title={scrumMaster?.user.name}
                        >
                            {scrumMaster ? scrumMaster.user.name : "none yet"}
                        </strong>
                        {scrumMaster && scrumMaster === me && <strong>(you)</strong>}
                    </span>

                    {showScrumMasterButton && (
                        <Button
                            type="button"
                            variant="secondary"
                            className={styles.scrumMasterButton}
                            onClick={() =>
                                onSetScrumMaster?.(me!.membershipId!, !iAmScrumMaster)
                            }
                        >
                            {iAmScrumMaster ? "Step down as Scrum Master" : "Become Scrum Master"}
                        </Button>
                    )}
                </div>
            )}

            {team ? (
                <div className={styles.body}>
                    <div className={detailStyles.membersTable}>
                        <div className={detailStyles.tableHeader}>
                            <span>MEMBER</span>
                            <span>ROLE</span>
                            <span>AVAILABILITY</span>
                            <span />
                        </div>

                        {team.members.map((member) => (
                            <div
                                key={member.user.id}
                                className={`${detailStyles.memberRow} ${
                                    member.user.id === currentUserId
                                        ? styles.currentUserRow
                                        : ""
                                } ${onMemberClick ? styles.clickableRow : ""}`}
                                role={onMemberClick ? "button" : undefined}
                                tabIndex={onMemberClick ? 0 : undefined}
                                aria-label={onMemberClick ? `View ${member.user.name}` : undefined}
                                onClick={onMemberClick ? () => onMemberClick(member.user.id) : undefined}
                                onKeyDown={(event) => handleRowKeyDown(event, member.user.id)}
                            >
                                <div className={detailStyles.memberIdentity}>
                                    <div
                                        className={`${detailStyles.memberAvatar} ${
                                            member.user.id === currentUserId
                                                ? styles.currentUserAvatar
                                                : ""
                                        }`}
                                    >
                                        {getMemberInitials(member.user.name)}
                                    </div>

                                    <span className={detailStyles.memberName}>
                                        {member.user.name}
                                        {member.user.id === currentUserId && (
                                            <span className={styles.youLabel}> (you)</span>
                                        )}
                                    </span>
                                </div>

                                <span className={detailStyles.memberRole}>
                                    {member.role === "SCRUM_MASTER" ? "SCRUM MASTER" : member.user.role}
                                </span>
                                <span className={detailStyles.memberAvailability}>
                                    {formatAvailability(availability, member.user.id)}
                                </span>

                                <span />
                            </div>
                        ))}
                    </div>
                </div>
            ) : (
                <p className={styles.emptyMessage}>
                    You are not in a team in this sprint.
                </p>
            )}
        </section>
    );
}