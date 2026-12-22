import importlib
from datetime import date

from django.apps import apps
from django.test import TestCase

from .models import Version


class VersionDefaultMigrationTests(TestCase):
    def test_earliest_start_date_becomes_default_when_none_exists(self):
        setup_version = Version.objects.get(is_default=True)
        setup_version.is_default = False
        setup_version.start_date = date(2022, 1, 1)
        setup_version.end_date = setup_version.start_date
        setup_version.save(update_fields=["is_default", "start_date", "end_date"])

        earliest = Version.objects.create(
            version_string="EARLY",
            start_date=date(2020, 1, 1),
            end_date=date(2020, 1, 1),
        )
        Version.objects.create(
            version_string="LATE",
            start_date=date(2021, 1, 1),
            end_date=date(2021, 1, 1),
        )

        migration = importlib.import_module(
            "versions.migrations.0002_version_is_default_version_one_default_version"
        )
        migration.bootstrap_version_state(apps, None)

        earliest.refresh_from_db()
        self.assertTrue(earliest.is_default)
        self.assertEqual(
            Version.objects.filter(is_default=True).values_list("pk", flat=True).get(),
            earliest.pk,
        )
