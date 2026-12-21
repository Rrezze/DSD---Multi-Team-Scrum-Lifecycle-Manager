from datetime import date

from django.db import IntegrityError, transaction
from django.test import TestCase

from .models import Version


class VersionModelTests(TestCase):
    def test_version_string_can_be_null_for_multiple_versions(self):
        first = Version.objects.create(
            version_string=None,
            start_date=date(2026, 1, 1),
            end_date=date(2026, 2, 1),
        )
        second = Version.objects.create(
            version_string=None,
            start_date=date(2026, 2, 1),
        )

        self.assertIsNone(first.version_string)
        self.assertIsNone(second.version_string)

    def test_end_date_is_optional(self):
        version = Version.objects.create(
            version_string="1.0.0",
            is_current=True,
            start_date=date(2026, 1, 1),
        )

        self.assertIsNone(version.end_date)

    def test_only_one_version_can_be_current(self):
        Version.objects.create(
            version_string="1.0.0",
            is_current=True,
            start_date=date(2026, 1, 1),
            end_date=date(2026, 2, 1),
        )

        with self.assertRaises(IntegrityError), transaction.atomic():
            Version.objects.create(
                version_string="2.0.0",
                is_current=True,
                start_date=date(2026, 2, 1),
            )

    def test_end_date_cannot_be_before_start_date(self):
        with self.assertRaises(IntegrityError), transaction.atomic():
            Version.objects.create(
                version_string="1.0.0",
                start_date=date(2026, 2, 1),
                end_date=date(2026, 1, 31),
            )

        same_day_version = Version.objects.create(
            version_string="1.0.1",
            start_date=date(2026, 2, 1),
            end_date=date(2026, 2, 1),
        )
        self.assertEqual(same_day_version.end_date, date(2026, 2, 1))

    def test_versions_can_share_a_boundary_date(self):
        Version.objects.create(
            version_string="1.0.0",
            start_date=date(2026, 12, 13),
            end_date=date(2026, 12, 17),
        )

        next_version = Version.objects.create(
            version_string="1.1",
            start_date=date(2026, 12, 17),
            end_date=date(2026, 12, 21),
        )

        self.assertEqual(Version.objects.count(), 2)
        self.assertEqual(next_version.start_date, date(2026, 12, 17))

    def test_overlaps_beyond_shared_boundary_are_rejected(self):
        Version.objects.create(
            version_string="1.2",
            start_date=date(2026, 12, 22),
            end_date=date(2026, 12, 25),
        )

        with self.assertRaises(IntegrityError), transaction.atomic():
            Version.objects.create(
                version_string="next",
                start_date=date(2026, 12, 23),
                end_date=date(2026, 12, 28),
            )

    def test_open_ended_range_cannot_overlap_a_later_version(self):
        Version.objects.create(
            version_string="1.0.0",
            start_date=date(2026, 1, 1),
        )

        with self.assertRaises(IntegrityError), transaction.atomic():
            Version.objects.create(
                version_string="2.0.0",
                start_date=date(2026, 2, 1),
            )
