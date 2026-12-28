from django.db import migrations


def fill_defaults(apps, schema_editor):
    """New sprints used to copy the last sprint. Its teams and refined
    capacities become the defaults, so existing data behaves as before."""
    Sprint = apps.get_model("sprints", "Sprint")
    User = apps.get_model("users", "User")
    Team = apps.get_model("teams", "Team")
    TeamMembership = apps.get_model("teams", "TeamMembership")
    TeamSprintCapacity = apps.get_model("teams", "TeamSprintCapacity")

    last = Sprint.objects.order_by("-start_date").first()
    if last is None:
        return
    for membership in TeamMembership.objects.filter(sprint=last):
        User.objects.filter(pk=membership.user_id).update(
            default_team_id=membership.team_id
        )
    for capacity in TeamSprintCapacity.objects.filter(sprint=last):
        Team.objects.filter(pk=capacity.team_id).update(
            default_refined_points=capacity.refined_points
        )


class Migration(migrations.Migration):

    dependencies = [
        ("users", "0007_user_default_team"),
        ("teams", "0010_team_default_refined_points"),
        ("sprints", "0004_sprint_no_overlapping_dates"),
    ]

    operations = [
        migrations.RunPython(fill_defaults, migrations.RunPython.noop),
    ]
