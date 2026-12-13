from django.contrib.auth.hashers import make_password
from django.db import migrations

DEFAULT_EM_USERNAME = "em"


def create_default_em(apps, schema_editor):
    User = apps.get_model("users", "User")
    User.objects.get_or_create(
        username=DEFAULT_EM_USERNAME,
        defaults={
            "first_name": "Default",
            "last_name": "Engineering Manager",
            "role": "ENGINEERING_MANAGER",
            # make_password(None) = unusable password, nobody can log in
            "password": make_password(None),
        },
    )


def delete_default_em(apps, schema_editor):
    User = apps.get_model("users", "User")
    User.objects.filter(username=DEFAULT_EM_USERNAME).delete()


class Migration(migrations.Migration):

    dependencies = [
        ("users", "0004_absence"),
    ]

    operations = [
        migrations.RunPython(create_default_em, delete_default_em),
    ]
