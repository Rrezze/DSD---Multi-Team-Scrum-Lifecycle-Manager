from django.db import models
from django.db.models import F, Q


class Version(models.Model):
    """Versions may have overlapping inclusive date ranges."""

    name = models.CharField(max_length=100)
    description = models.TextField(blank=True, default="")
    is_current = models.BooleanField(default=False)
    is_default = models.BooleanField(default=False, editable=False)
    start_date = models.DateField()
    end_date = models.DateField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-is_current", "id"]
        constraints = [
            models.UniqueConstraint(
                fields=["is_current"],
                condition=Q(is_current=True),
                name="one_current_version",
            ),
            models.UniqueConstraint(
                fields=["is_default"],
                condition=Q(is_default=True),
                name="one_default_version",
            ),
            models.CheckConstraint(
                condition=Q(end_date__isnull=True) | Q(end_date__gte=F("start_date")),
                name="version_end_date_not_before_start_date",
            ),
        ]

    def __str__(self):
        return self.name or f"Version {self.pk}"
