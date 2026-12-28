from django.conf import settings
from django.db import models


class Ticket(models.Model):

    class Type(models.TextChoices):
        EPIC = "EPIC", "Epic"
        STORY = "STORY", "Story"
        TASK = "TASK", "Task"
        BUG = "BUG", "Bug"

    class Status(models.TextChoices):
        TODO = "TODO", "To Do"
        IN_PROGRESS = "IN_PROGRESS", "In Progress"
        WAITING_FOR_QA = "WAITING_FOR_QA", "Waiting for QA"
        IN_QA = "IN_QA", "In QA"
        DONE = "DONE", "Done"
    
    class PriorityLevel(models.TextChoices):
        HIGH = "HIGH", "High"
        MEDIUM = "MEDIUM", "Medium"
        LOW = "LOW", "Low"

    type = models.CharField(max_length=16, choices=Type.choices)
    title = models.CharField(max_length=255)
    description = models.TextField(blank=True)
    estimate_points = models.PositiveSmallIntegerField(null=True, blank=True)
    # lower number = higher in the backlog
    priority = models.PositiveIntegerField()
    # High / Medium / Low label; many tickets can share it.
    # The order of the backlog is still `priority`.
    priority_level = models.CharField(
        max_length=8,
        choices=PriorityLevel.choices,
        default=PriorityLevel.MEDIUM,
    )
    status = models.CharField(
        max_length=16, choices=Status.choices, default=Status.TODO
    )
    # epic -> story -> task/bug
    parent = models.ForeignKey(
        "self",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="children",
    )

    sprint = models.ForeignKey(
        "sprints.Sprint",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="tickets",
    )

    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="created_tickets",
    )
    
    # a ticket can be worked on by more than one person
    assignees = models.ManyToManyField(
        settings.AUTH_USER_MODEL,
        blank=True,
        related_name="assigned_tickets",
    )

    # one team at first, more can be added (e.g. another team does QA);
    # no team = shared pool
    teams = models.ManyToManyField(
        "teams.Team",
        blank=True,
        related_name="tickets",
    )

    completed_in_version = models.ForeignKey(
        "versions.Version",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="completed_tickets",
    )
    found_in = models.ForeignKey(
        "versions.Version",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="found_tickets",
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["priority", "id"]
        constraints = [
            models.CheckConstraint(
                condition=(
                    models.Q(type="BUG", found_in__isnull=False)
                    | (~models.Q(type="BUG") & models.Q(found_in__isnull=True))
                ),
                name="bug_requires_found_in_version",
            ),
        ]

    def __str__(self):
        return f"[{self.type}] {self.title}"


class SprintHistory(models.Model):
    """A ticket that was not done when its sprint ended (S5-01).

    When a sprint ends, its unfinished tickets move on to the next sprint (or
    back to the product backlog). This row keeps where the ticket was: its
    status and teams at the end of that sprint, so the past sprint's team
    board still shows it as it was. The other details come from the ticket.
    """

    ticket = models.ForeignKey(
        Ticket, on_delete=models.CASCADE, related_name="sprint_history"
    )
    sprint = models.ForeignKey(
        "sprints.Sprint", on_delete=models.CASCADE, related_name="history"
    )
    status = models.CharField(max_length=16, choices=Ticket.Status.choices)
    teams = models.ManyToManyField("teams.Team", blank=True, related_name="+")
    moved_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["sprint__start_date", "id"]
        constraints = [
            models.UniqueConstraint(
                fields=["ticket", "sprint"], name="one_history_row_per_ticket_and_sprint"
            )
        ]

    def __str__(self):
        return f"{self.ticket} in {self.sprint} ({self.status})"
