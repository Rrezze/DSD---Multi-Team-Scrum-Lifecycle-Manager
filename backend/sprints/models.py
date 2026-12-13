from django.contrib.postgres.constraints import ExclusionConstraint
from django.contrib.postgres.fields import RangeOperators
from django.db import models
from django.db.models import F, Func, Value


class Sprint(models.Model):
    """A two-week sprint shared by all teams."""

    name = models.CharField(max_length=100)
    start_date = models.DateField()
    end_date = models.DateField()
    goal = models.TextField(blank=True)

    class Meta:
        ordering = ["start_date"]
        constraints = [
            ExclusionConstraint(
                name="sprints_no_overlapping_dates",
                expressions=[
                    (
                        Func(
                            F("start_date"),
                            F("end_date"),
                            Value("[]"),
                            function="DATERANGE",
                        ),
                        RangeOperators.OVERLAPS,
                    )
                ],
            )
        ]

    def __str__(self):
        return self.name
