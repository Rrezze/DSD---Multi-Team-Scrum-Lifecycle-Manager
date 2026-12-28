from datetime import date

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from tickets.demo_data import create_demo_data, delete_demo_data, demo_data_exists


class Command(BaseCommand):
    help = (
        "Fill the database with the same example data for everyone (users, teams, "
        "sprints and tickets). Only adds data; --reset deletes the example data "
        "first and creates it again. Nothing else is changed."
    )

    def add_arguments(self, parser):
        parser.add_argument(
            "--reset",
            action="store_true",
            help="Delete the example data created before and create it again.",
        )
        parser.add_argument(
            "--today",
            help="Place the sprints around this date (YYYY-MM-DD) instead of today.",
        )

    def handle(self, *args, **options):
        today = timezone.localdate()
        if options["today"]:
            try:
                today = date.fromisoformat(options["today"])
            except ValueError:
                raise CommandError("Use --today YYYY-MM-DD, e.g. --today 2026-12-22.")

        if not options["reset"] and demo_data_exists():
            self.stdout.write(
                "The example data is already there. Use --reset to create it again."
            )
            return

        # all or nothing: if creating fails, the old example data is kept
        with transaction.atomic():
            if options["reset"]:
                delete_demo_data()
                self.stdout.write("Deleted the old example data.")
            created = create_demo_data(today)
        self.stdout.write(
            self.style.SUCCESS(
                f"Created {created['users']} users, {created['teams']} teams, "
                f"{created['sprints']} sprints and {created['tickets']} tickets "
                f"({created['moved']} moved on from finished sprints)."
            )
        )
