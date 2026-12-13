from django.contrib.postgres.constraints import ExclusionConstraint
from django.contrib.postgres.fields import RangeOperators
from django.db import migrations, models
from django.db.models import F, Func, Value


class Migration(migrations.Migration):

    dependencies = [
        ("sprints", "0003_create_fixed_sprint"),
    ]

    operations = [
        migrations.AddConstraint(
            model_name="sprint",
            constraint=ExclusionConstraint(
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
            ),
        ),
    ]
