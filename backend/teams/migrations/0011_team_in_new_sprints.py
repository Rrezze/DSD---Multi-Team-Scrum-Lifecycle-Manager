from django.db import migrations, models


def fill_in_new_sprints(apps, schema_editor):
    """New sprints used to start with the active teams of the last sprint.
    Only those teams stay in new sprints, so existing data behaves as before."""
    Sprint = apps.get_model("sprints", "Sprint")
    Team = apps.get_model("teams", "Team")
    TeamSprint = apps.get_model("teams", "TeamSprint")

    last = Sprint.objects.order_by("-start_date").first()
    if last is None:
        return
    in_last_sprint = TeamSprint.objects.filter(sprint=last).values("team")
    Team.objects.exclude(is_active=True, pk__in=in_last_sprint).update(
        in_new_sprints=False
    )


class Migration(migrations.Migration):

    dependencies = [
        ("teams", "0010_team_default_refined_points"),
        ("sprints", "0004_sprint_no_overlapping_dates"),
    ]

    operations = [
        migrations.AddField(
            model_name="team",
            name="in_new_sprints",
            field=models.BooleanField(default=True),
        ),
        migrations.RunPython(fill_in_new_sprints, migrations.RunPython.noop),
    ]
