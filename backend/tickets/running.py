"""Too many tickets running in a team (PB-27, S5-08).

A team gets a warning when it has more than 1.5 tickets In Progress or In QA
per member in a sprint, e.g. 8 tickets for 5 people. It is only a warning:
moving a ticket is never blocked, so the team can still decide to do it.
"""

from django.db.models import Count

from teams.models import Team, TeamMembership

from .models import Ticket

RUNNING_STATUSES = (Ticket.Status.IN_PROGRESS, Ticket.Status.IN_QA)
RUNNING_PER_MEMBER = 1.5


def running_overview(sprint, team_ids=None):
    """For each team in the sprint (members or running tickets), ordered by
    name: its members, its running tickets and whether that's too many."""
    members = TeamMembership.objects.filter(sprint=sprint)
    running = Ticket.objects.filter(sprint=sprint, status__in=RUNNING_STATUSES)
    if team_ids is not None:
        members = members.filter(team_id__in=team_ids)
        running = running.filter(teams__in=team_ids)

    member_counts = dict(
        members.values_list("team_id").annotate(n=Count("user", distinct=True))
    )
    running_counts = dict(
        running.values_list("teams").annotate(n=Count("pk", distinct=True))
    )
    running_counts.pop(None, None)  # tickets without a team
    if team_ids is not None:
        running_counts = {k: v for k, v in running_counts.items() if k in team_ids}

    teams = Team.objects.filter(pk__in=set(member_counts) | set(running_counts)).order_by("name")
    return [
        team_running(team, member_counts.get(team.pk, 0), running_counts.get(team.pk, 0))
        for team in teams
    ]


def team_running(team, members, running):
    too_many = running > members * RUNNING_PER_MEMBER
    return {
        "team": team.pk,
        "team_name": team.name,
        "members": members,
        "running_tickets": running,
        "max_running_tickets": int(members * RUNNING_PER_MEMBER),
        "too_many_running": too_many,
        "warning": (
            f"This team has {members} {'person' if members == 1 else 'people'} "
            f"and {running} tickets running"
            if too_many
            else ""
        ),
    }


def running_warnings(ticket):
    """The warnings for the teams of a ticket in its sprint, after a change.
    Empty when the ticket isn't running, isn't in a sprint, or no team of it
    has too many tickets running."""
    if ticket.sprint_id is None or ticket.status not in RUNNING_STATUSES:
        return []
    team_ids = set(ticket.teams.values_list("pk", flat=True))
    if not team_ids:
        return []
    return [
        entry
        for entry in running_overview(ticket.sprint, team_ids)
        if entry["too_many_running"]
    ]
