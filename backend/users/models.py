from django.contrib.auth.models import AbstractUser, UserManager
from django.db import models
from django.db.models.functions import Lower

# Created by the users.0002_create_default_po migration, so there is always
# a PO account to log in with. It must keep its username and role, and stay
# active.
DEFAULT_PO_USERNAME = "po"

# Created by the users.0005_create_default_em migration, so there is always
# an EM account to log in with. Like the PO, it keeps its username and role.
DEFAULT_EM_USERNAME = "em"

# Created by the users.0009_create_default_admin migration, so there
# is always an Admin account. Like the PO, it keeps its username and role.
DEFAULT_ADMIN_USERNAME = "admin"


class ActiveUserManager(UserManager):
    def get_by_natural_key(self, username):
        # A username is only unique among active users, so a deleted
        # (deactivated) user with the same username is skipped.
        return self.get(username__iexact=username, is_active=True)


class User(AbstractUser):

    # Unique only among active users (see Meta), so the username of a
    # deleted (deactivated) user can be given to a new user.
    username = models.CharField(
        "username",
        max_length=150,
        validators=[AbstractUser.username_validator],
    )

    objects = ActiveUserManager()

    class Role(models.TextChoices):
        ADMIN = "ADMIN", "Admin"
        PRODUCT_OWNER = "PRODUCT_OWNER", "Product Owner"
        DEVELOPER = "DEVELOPER", "Developer"
        ENGINEERING_MANAGER = "ENGINEERING_MANAGER", "Engineering Manager"

    role = models.CharField(
        max_length=32,
        choices=Role.choices,
        default=Role.DEVELOPER,
    )

    # The team of a user is stored per sprint in teams.TeamMembership.

    # The team new sprints put the user in. Set by "following" changes,
    # not by "only this sprint" ones.
    default_team = models.ForeignKey(
        "teams.Team",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="default_members",
    )

    class Meta(AbstractUser.Meta):
        constraints = [
            # Login ignores upper/lower case, so "Ana" and "ana" can't both
            # be active.
            models.UniqueConstraint(
                Lower("username"),
                condition=models.Q(is_active=True),
                name="unique_active_username",
            )
        ]

    def __str__(self):
        return self.get_full_name() or self.username


class Absence(models.Model):
    """A period when a user can't work (holiday, sickness...). Used later to
    lower the team capacity in every sprint it overlaps.

    hours is only for a partial day off (e.g. a 4-hour appointment); when it
    is empty, all the days from start_date to end_date count as absent.
    """

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="absences")
    start_date = models.DateField()
    end_date = models.DateField()
    reason = models.CharField(max_length=200, blank=True)
    hours = models.PositiveSmallIntegerField(null=True, blank=True)

    class Meta:
        ordering = ["start_date", "id"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(end_date__gte=models.F("start_date")),
                name="absence_ends_after_it_starts",
            )
        ]

    def __str__(self):
        return f"{self.user} absent {self.start_date} - {self.end_date}"
