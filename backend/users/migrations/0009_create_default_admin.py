from django.contrib.auth.hashers import make_password
from django.db import migrations, models

DEFAULT_ADMIN_USERNAME = "admin"


def create_default_admin(apps, schema_editor):
    User = apps.get_model("users", "User")
    # Usernames are unique among active users, ignoring upper/lower case. If
    # there is already an active "admin" (e.g. from createsuperuser), it
    # becomes the default Admin. A deleted (deactivated) one stays as it is.
    existing = User.objects.filter(
        username__iexact=DEFAULT_ADMIN_USERNAME, is_active=True
    )
    if existing.update(username=DEFAULT_ADMIN_USERNAME, role="ADMIN"):
        return
    User.objects.create(
        username=DEFAULT_ADMIN_USERNAME,
        first_name="Default",
        last_name="Admin",
        role="ADMIN",
        # make_password(None) = unusable password, nobody can log in with one
        password=make_password(None),
    )


def delete_default_admin(apps, schema_editor):
    User = apps.get_model("users", "User")
    User.objects.filter(username=DEFAULT_ADMIN_USERNAME, role="ADMIN").delete()


class Migration(migrations.Migration):

    dependencies = [
        ("users", "0008_fill_default_team_and_capacity"),
    ]

    operations = [
        migrations.AlterField(
            model_name="user",
            name="role",
            field=models.CharField(
                choices=[
                    ("ADMIN", "Admin"),
                    ("PRODUCT_OWNER", "Product Owner"),
                    ("DEVELOPER", "Developer"),
                    ("ENGINEERING_MANAGER", "Engineering Manager"),
                ],
                default="DEVELOPER",
                max_length=32,
            ),
        ),
        migrations.RunPython(create_default_admin, delete_default_admin),
    ]
