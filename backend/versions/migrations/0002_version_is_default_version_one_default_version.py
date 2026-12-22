from django.db import migrations, models
from django.utils import timezone


def bootstrap_version_state(apps, schema_editor):
    Version = apps.get_model("versions", "Version")
    if Version.objects.exists():
        if not Version.objects.filter(is_current=True).exists():
            version = Version.objects.order_by("pk").first()
            version.is_current = True
            version.save(update_fields=["is_current"])
        if not Version.objects.filter(is_default=True).exists():
            version = Version.objects.order_by("start_date", "pk").first()
            version.is_default = True
            version.save(update_fields=["is_default"])
        return

    Version.objects.create(
        version_string="INITIAL",
        name="Default version",
        is_current=True,
        is_default=True,
        start_date=timezone.localdate(),
    )


CREATE_ACTIVE_VERSION_FUNCTION = """
CREATE FUNCTION versions_require_active_version() RETURNS trigger AS $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM versions_version WHERE is_current
    ) THEN
        RAISE EXCEPTION 'At least one version must remain active'
            USING ERRCODE = '23514';
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;
"""

CREATE_ACTIVE_VERSION_TRIGGER = """
CREATE CONSTRAINT TRIGGER one_current_version_must_exist
AFTER INSERT OR UPDATE OR DELETE ON versions_version
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW
EXECUTE FUNCTION versions_require_active_version();
"""


class Migration(migrations.Migration):

    dependencies = [
        ('versions', '0001_initial'),
    ]

    operations = [
        migrations.AddField(
            model_name='version',
            name='is_default',
            field=models.BooleanField(default=False, editable=False),
        ),
        migrations.AddConstraint(
            model_name='version',
            constraint=models.UniqueConstraint(condition=models.Q(('is_default', True)), fields=('is_default',), name='one_default_version'),
        ),
        migrations.RunPython(bootstrap_version_state, migrations.RunPython.noop),
        migrations.RunSQL(
            CREATE_ACTIVE_VERSION_FUNCTION,
            "DROP FUNCTION IF EXISTS versions_require_active_version()",
        ),
        migrations.RunSQL(
            CREATE_ACTIVE_VERSION_TRIGGER,
            "DROP TRIGGER IF EXISTS one_current_version_must_exist ON versions_version",
        ),
    ]
