from datetime import timedelta

from django.utils import timezone

from sprints.models import Sprint


def create_lifecycle_sprints():
    today = timezone.localdate()
    fixed_sprint = Sprint.objects.get(name="Sprint 1")

    past_end = min(
        today - timedelta(days=15),
        fixed_sprint.start_date - timedelta(days=1),
    )
    past_sprint = Sprint.objects.create(
        name="Past",
        start_date=past_end - timedelta(days=13),
        end_date=past_end,
    )

    if fixed_sprint.start_date <= today <= fixed_sprint.end_date:
        current_sprint = fixed_sprint
    else:
        current_start = today - timedelta(days=3)
        current_end = today + timedelta(days=10)
        if current_start <= fixed_sprint.end_date and current_end >= fixed_sprint.start_date:
            if today < fixed_sprint.start_date:
                current_end = fixed_sprint.start_date - timedelta(days=1)
            else:
                current_start = fixed_sprint.end_date + timedelta(days=1)
        current_sprint = Sprint.objects.create(
            name="Current",
            start_date=current_start,
            end_date=current_end,
        )

    future_start = max(
        today + timedelta(days=11),
        fixed_sprint.end_date + timedelta(days=1),
        current_sprint.end_date + timedelta(days=1),
    )
    future_sprint = Sprint.objects.create(
        name="Future",
        start_date=future_start,
        end_date=future_start + timedelta(days=13),
    )
    return past_sprint, current_sprint, future_sprint
