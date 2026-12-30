"""Preconditions for UC-01 (TC-01a, TC-01b, TC-18). Run on a new database:

    docker compose exec backend python -m seeds.test_data_uc01

A new database already has: po, em, admin and the active "Default version".
This adds what is missing: one Developer and one planned sprint.
"""
import os
from datetime import timedelta

import django

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
django.setup()

from django.contrib.auth import get_user_model  # noqa: E402
from django.db import transaction  # noqa: E402
from django.utils import timezone  # noqa: E402

from sprints.models import Sprint  # noqa: E402
from tickets.models import Ticket  # noqa: E402


@transaction.atomic
def main():
    User = get_user_model()
    if Ticket.objects.exists() or User.objects.filter(username="dev1").exists():
        raise SystemExit(
            "The database is not empty. Run: docker compose down -v"
        )

    # TC-01b: log in as a Developer
    User.objects.create(
        username="dev1", email="dev1@example.com", role=User.Role.DEVELOPER
    )

    # TC-18: a planned sprint, starting next Monday
    today = timezone.localdate()
    start = today + timedelta(days=7 - today.weekday())
    Sprint.objects.create(
        name="Sprint 2", start_date=start, end_date=start + timedelta(days=13)
    )

    print(f"Created dev1 and Sprint 2 (starts {start}).")


if __name__ == "__main__":
    main()
