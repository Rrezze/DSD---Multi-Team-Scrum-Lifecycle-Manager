"""Capacity of teams in a sprint (TEAM-7).

Capacity is only given for a whole team, never per member. It is calculated
from the members' absences (TEAM-6): for each week of the sprint, a member
counts:
- 1 if available for most of the week (at least 75%),
- 0.5 if available for about half of it (at least 25%),
- 0 otherwise.
Each full person-week is worth POINTS_PER_PERSON_WEEK story points, as agreed
with the client.

The EM can replace the calculated capacity of a team in one sprint with a
refined value (TeamSprintCapacity, S4-18). This module only calculates the
base capacity; the refined value is applied in TeamCapacityView.
"""

from datetime import timedelta

HOURS_PER_DAY = 8
POINTS_PER_PERSON_WEEK = 10


def working_days(start, end):
    """Number of Monday-Friday days from start to end, both included."""
    days = 0
    day = start
    while day <= end:
        if day.weekday() < 5:
            days += 1
        day += timedelta(days=1)
    return days


def absent_hours(user, start, end):
    """Hours the user is absent between start and end (both included).

    An absence with hours set (a partial day) counts those hours. Without
    hours, every working day of the absence in the period counts as a full day.
    """
    total = 0
    for absence in user.absences.all():
        s = max(absence.start_date, start)
        e = min(absence.end_date, end)
        days = working_days(s, e) if s <= e else 0
        if days == 0:
            continue
        if absence.hours is not None:
            total += min(absence.hours, days * HOURS_PER_DAY)
        else:
            total += days * HOURS_PER_DAY
    return total


def member_weeks(membership):
    """How many full weeks the member counts for in the sprint (1, 0.5 or 0
    per week). Only used to calculate the team capacity."""
    sprint = membership.sprint
    total = 0
    week_start = sprint.start_date
    while week_start <= sprint.end_date:
        week_end = min(week_start + timedelta(days=6), sprint.end_date)
        hours = working_days(week_start, week_end) * HOURS_PER_DAY
        if hours:
            free = hours - absent_hours(membership.user, week_start, week_end)
            ratio = free / hours
            if ratio >= 0.75:
                total += 1
            elif ratio >= 0.25:
                total += 0.5
        week_start += timedelta(days=7)
    return total


def team_capacity_points(memberships):
    """Capacity of a team in story points, from its memberships in one sprint."""
    return int(sum(member_weeks(m) for m in memberships) * POINTS_PER_PERSON_WEEK)

def availability_percent(user, sprint):
    """How much of the sprint the user is available, in % of its working
    hours (TEAM-8). Shown per member; capacity in points is only per team."""
    hours = working_days(sprint.start_date, sprint.end_date) * HOURS_PER_DAY
    if hours == 0:
        return 100
    free = hours - absent_hours(user, sprint.start_date, sprint.end_date)
    return round(100 * max(free, 0) / hours)