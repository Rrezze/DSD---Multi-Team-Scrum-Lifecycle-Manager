from django.contrib.postgres.constraints import ExclusionConstraint
from django.contrib.postgres.fields import RangeOperators
from django.db import models
from django.db.models import F, Func, Q, Value


class Version(models.Model):
    """Versions may have overlapping inclusive date ranges."""

    version_string = models.CharField(max_length=16, unique=True, null=True, blank=True)
    name = models.CharField(max_length=100, blank=True)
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
            ExclusionConstraint(
                name="versions_no_overlapping_date_interiors",
                expressions=[
                    (
                        Func(
                            F("start_date"),
                            F("end_date"),
                            Value("[)"),
                            function="DATERANGE",
                        ),
                        RangeOperators.OVERLAPS,
                    )
                ],
            ),
        ]

    def __str__(self):
        return self.name or self.version_string or f"Version {self.pk}"
