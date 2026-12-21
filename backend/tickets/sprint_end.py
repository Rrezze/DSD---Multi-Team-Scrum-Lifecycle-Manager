from django.db import transaction
from django.utils import timezone

from sprints.models import Sprint
from teams.models import TeamSprint

from .models import SprintHistory, Ticket


def close_ended_sprints(today=None):
    """Move the unfinished tickets of ended sprints on (S5-01).

    For every sprint that has ended, its tickets that are not DONE go to the
    next sprint that hasn't ended yet, or back to the product backlog when
    there is none. A ticket with teams also goes back to the backlog when
    none of its teams is in the next sprint (one of them is enough to stay
    in it). Before moving, a SprintHistory row saves the ticket's status and
    teams in the ended sprint. DONE tickets stay in their sprint.
    Running it again does nothing new. Returns how many tickets were moved.
    """
    today = today or timezone.localdate()
    ended_sprint_ids = (
        Ticket.objects.filter(sprint__end_date__lt=today)
        .exclude(status=Ticket.Status.DONE)
        .values_list("sprint_id", flat=True)
        .distinct()
    )
    moved = 0
    for sprint in Sprint.objects.filter(pk__in=list(ended_sprint_ids)).order_by("start_date"):
        next_sprint = (
            Sprint.objects.filter(start_date__gt=sprint.end_date, end_date__gte=today)
            .order_by("start_date")
            .first()
        )
        next_sprint_teams = set(
            TeamSprint.objects.filter(sprint=next_sprint).values_list("team_id", flat=True)
        ) if next_sprint else set()
        with transaction.atomic():
            tickets = (
                Ticket.objects.select_for_update()
                .filter(sprint=sprint)
                .exclude(status=Ticket.Status.DONE)
            )
            for ticket in tickets:
                history, created = SprintHistory.objects.get_or_create(
                    ticket=ticket, sprint=sprint, defaults={"status": ticket.status}
                )
                team_ids = set(ticket.teams.values_list("pk", flat=True))
                if created:
                    history.teams.set(team_ids)
                if team_ids and not team_ids & next_sprint_teams:
                    ticket.sprint = None
                else:
                    ticket.sprint = next_sprint
                ticket.save(update_fields=["sprint", "updated_at"])
                moved += 1
    return moved
