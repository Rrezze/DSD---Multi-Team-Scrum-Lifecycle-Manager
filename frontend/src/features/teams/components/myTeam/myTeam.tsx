/**
 * My Team Component
 *
 * Shown to developers instead of "Not in a Team": the team the
 * logged-in developer belongs to in the selected sprint, with its
 * capacity and members. Uses the same table as Team Details.
 */

import type { Team } from "../../teamsTypes";
import { formatAvailability } from "../../teamsAvailability";
import detailStyles from "../teamDetails/teamDetails.module.css";
import styles from "./myTeam.module.css";

interface MyTeamProps {
    team: Team | null;
    currentUserId: number;
    // Each member's availability in the sprint, in % (TEAM-8).
    availability?: Map<number, number>;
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

export default function MyTeam({ team, currentUserId, availability }: MyTeamProps) {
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
                                }`}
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
                                    {member.user.role}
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