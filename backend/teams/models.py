from django.conf import settings
from django.db import models
from django.db.models import Q
from django.db.models.functions import Lower


class Team(models.Model):
    name = models.CharField(max_length=100)
    description = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)
    # Set by refining the capacity with "following". Empty: new sprints use
    # the calculated capacity.
    default_refined_points = models.PositiveIntegerField(null=True, blank=True)
    # Whether new sprints start with this team. True for a team created with
    # "following", turned off by deleting it with "following" or when it's
    # deactivated.
    in_new_sprints = models.BooleanField(default=True)

    class Meta:
        constraints = [
            # Only active teams need different names (any letter case),
            # so a deleted team's name can be used again.
            models.UniqueConstraint(
                Lower("name"),
                condition=Q(is_active=True),
                name="unique_active_team_name",
            )
        ]

    def __str__(self):
        return self.name


class TeamMembership(models.Model):
    """Which team a user is in for a sprint and their role in the team.

    Kept per sprint, so changing teams later doesn't change past sprints.
    """

    class Role(models.TextChoices):
        DEVELOPER = "DEVELOPER", "Developer"
        SCRUM_MASTER = "SCRUM_MASTER", "Scrum Master"

    sprint = models.ForeignKey(
        "sprints.Sprint", on_delete=models.CASCADE, related_name="team_memberships"
    )
    team = models.ForeignKey(
        Team, on_delete=models.CASCADE, related_name="team_memberships"
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="team_memberships",
    )
    role = models.CharField(max_length=16, choices=Role.choices, default=Role.DEVELOPER)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["sprint", "user"], name="one_team_per_user_per_sprint"
            ),
            # One Scrum Master per team in a sprint (ROL-3), also when two
            # Developers take the role at the same time.
            models.UniqueConstraint(
                fields=["sprint", "team"],
                condition=Q(role="SCRUM_MASTER"),
                name="one_scrum_master_per_team_per_sprint",
            ),
        ]

    def __str__(self):
        return f"{self.user} in {self.team} ({self.sprint})"
 
class TeamSprintCapacity(models.Model):
    """Capacity the EM set by hand for a team in one sprint (refined capacity).

    Optional: without a row, the team's capacity is the one calculated from
    its members' absences. With a row, refined_points replaces it.
    """

    team = models.ForeignKey(
        Team, on_delete=models.CASCADE, related_name="sprint_capacities"
    )
    sprint = models.ForeignKey(
        "sprints.Sprint", on_delete=models.CASCADE, related_name="team_capacities"
    )
    refined_points = models.PositiveIntegerField()

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["team", "sprint"], name="one_refined_capacity_per_team_per_sprint"
            )
        ]

    def __str__(self):
        return f"{self.team} in {self.sprint}: {self.refined_points} points"

class TeamSprint(models.Model):
    """Which sprints a team is part of (TEAM-5a).

    A team shows only in the sprints where it has a row, even when it has
    no members there, so creating or deleting a team in one sprint doesn't
    change the other sprints.
    """

    team = models.ForeignKey(
        Team, on_delete=models.CASCADE, related_name="team_sprints"
    )
    sprint = models.ForeignKey(
        "sprints.Sprint", on_delete=models.CASCADE, related_name="team_sprints"
    )

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["team", "sprint"], name="one_row_per_team_per_sprint"
            )
        ]

    def __str__(self):
        return f"{self.team} in {self.sprint}"


def delete_teams_if_unused(team_ids):
    """Delete these teams for good if nothing uses them anymore: already
    deleted (inactive), in no sprint, without members and without tickets.
    The other ones don't change."""
    Team.objects.filter(
        pk__in=team_ids,
        is_active=False,
        team_sprints__isnull=True,
        team_memberships__isnull=True,
        tickets__isnull=True,
    ).delete()
