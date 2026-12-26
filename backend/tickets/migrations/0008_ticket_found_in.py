import django.db.models.deletion
from django.db import migrations, models
from django.db.models import Q


def backfill_bug_found_in(apps, schema_editor):
    database = schema_editor.connection.alias
    Ticket = apps.get_model("tickets", "Ticket")
    Version = apps.get_model("versions", "Version")
    active_version = Version.objects.using(database).filter(is_current=True).first()
    if active_version is None:
        raise RuntimeError("Cannot backfill bug tickets without an active version.")
    Ticket.objects.using(database).filter(
        type="BUG",
        found_in__isnull=True,
    ).update(found_in_id=active_version.pk)


class Migration(migrations.Migration):

    dependencies = [
        ("tickets", "0007_merge_20261222_2307"),
        ("versions", "0003_version_description"),
    ]

    operations = [
        migrations.AddField(
            model_name="ticket",
            name="found_in",
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.PROTECT,
                related_name="found_tickets",
                to="versions.version",
            ),
        ),
        migrations.RunPython(backfill_bug_found_in, migrations.RunPython.noop),
        migrations.AddConstraint(
            model_name="ticket",
            constraint=models.CheckConstraint(
                condition=(
                    Q(type="BUG", found_in__isnull=False)
                    | (~Q(type="BUG") & Q(found_in__isnull=True))
                ),
                name="bug_requires_found_in_version",
            ),
        ),
    ]
