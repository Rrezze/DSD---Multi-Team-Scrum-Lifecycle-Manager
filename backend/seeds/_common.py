"""Shared helpers for the acceptance test seeds (not run directly)."""
import os
from datetime import date, timedelta

import django

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
django.setup()

from django.contrib.auth import get_user_model  # noqa: E402
from django.contrib.auth.hashers import make_password  # noqa: E402
from django.db import transaction  # noqa: E402
from django.utils import timezone  # noqa: E402

from sprints.models import Sprint  # noqa: E402
from teams.models import Team, TeamMembership, TeamSprint, TeamSprintCapacity  # noqa: E402
from tickets.models import Ticket  # noqa: E402
from tickets.sprint_end import close_ended_sprints  # noqa: E402,F401
from users.models import Absence  # noqa: E402,F401
from versions.models import Version  # noqa: E402

User = get_user_model()
S, T, L = Ticket.Status, Ticket.Type, Ticket.PriorityLevel
ANCHOR = date(2026, 11, 30)  # start of "Sprint 1", created by a migration
TWO_WEEKS = timedelta(days=14)


def run(build):
    """Run build() in one transaction, on a new database only."""
    if (Team.objects.exists() or Ticket.objects.exists()
            or User.objects.exclude(username__in=["po", "em", "admin"]).exists()):
        raise SystemExit("The database is not empty. Run: docker compose down -v")
    with transaction.atomic():
        build()
    print("Done.")


def sprints(*planned):
    """Return (finished, active, planned). `planned` are the names of the
    sprints after the active one; None gives the usual "Sprint N" name."""
    index = (timezone.localdate() - ANCHOR).days // 14
    if index < 1:
        raise SystemExit("Run this from 2026-12-14 on.")

    def sprint(number, name=None):
        start = ANCHOR + number * TWO_WEEKS
        return Sprint.objects.get_or_create(
            start_date=start,
            end_date=start + TWO_WEEKS - timedelta(days=1),
            defaults={"name": name or f"Sprint {number + 1}"},
        )[0]

    finished = [sprint(n) for n in range(index)]
    active = sprint(index)
    later = [sprint(index + i, name) for i, name in enumerate(planned, start=1)]
    return finished, active, later


def developer(username, **fields):
    user = User.objects.filter(username=username).first()
    return user or User.objects.create(
        username=username, email=f"{username}@example.com", first_name=username,
        role=User.Role.DEVELOPER, password=make_password(None), **fields)


def team(name, in_sprints, members=(), *, master=None, default=True, **fields):
    """A team in the given sprints, with the same members in each."""
    new = Team.objects.create(name=name, in_new_sprints=default, **fields)
    for sprint in in_sprints:
        TeamSprint.objects.create(team=new, sprint=sprint)
        for username in members:
            TeamMembership.objects.create(
                team=new, sprint=sprint, user=developer(username),
                role="SCRUM_MASTER" if username == master else "DEVELOPER")
    if default:
        for username in members:
            User.objects.filter(username=username).update(default_team=new)
    return new


def refined(a_team, sprint, points):
    TeamSprintCapacity.objects.create(team=a_team, sprint=sprint, refined_points=points)


def ticket(title, *teams, type=T.TASK, sprint=None, status=S.TODO, points=3,
           level=L.MEDIUM, parent=None, description=""):
    """Add a ticket at the bottom of the backlog."""
    new = Ticket.objects.create(
        title=title, type=type, status=status, estimate_points=points,
        priority=Ticket.objects.count() + 1, priority_level=level, parent=parent,
        description=description, sprint=sprint,
        completed_in_version=(Version.objects.get(is_current=True)
                              if status == S.DONE else None),
        found_in=(Version.objects.get(is_current=True)
                  if type == T.BUG else None),
        created_by=User.objects.get(username="po"))
    new.teams.set(teams)
    return new
