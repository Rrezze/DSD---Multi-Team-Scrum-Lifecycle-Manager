from django.core.management.base import BaseCommand

from tickets.sprint_end import close_ended_sprints


class Command(BaseCommand):
    help = "Move the unfinished tickets of ended sprints to the next sprint or the backlog."

    def handle(self, *args, **options):
        moved = close_ended_sprints()
        self.stdout.write(f"Moved {moved} unfinished ticket(s).")
