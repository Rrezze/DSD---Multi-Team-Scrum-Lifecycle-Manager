from datetime import date

from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from .models import Version


class VersionApiTests(APITestCase):
    url = "/api/versions/"

    def setUp(self):
        self.default = Version.objects.get(is_default=True)
        self.default.start_date = date(2020, 1, 1)
        self.default.end_date = self.default.start_date
        self.default.save(update_fields=["start_date", "end_date"])

    def create_version(self, version_string, start_date, **extra):
        is_current = extra.pop("is_current", False)
        version = Version.objects.create(
            version_string=version_string,
            start_date=date.fromisoformat(start_date),
            is_current=False,
            **extra,
        )
        if is_current:
            response = self.client.patch(
                f"{self.url}{version.pk}/",
                {"is_current": True},
                format="json",
            )
            self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
            version.refresh_from_db()
        return version

    def test_create_and_get_single_version(self):
        response = self.client.post(
            self.url,
            {
                "version_string": " 1.0.0 ",
                "name": " First release ",
                "start_date": "2026-01-01",
                "end_date": "2026-02-01",
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        version = Version.objects.get(pk=response.data["id"])
        self.assertEqual(version.version_string, "1.0.0")
        self.assertEqual(version.name, "First release")
        self.assertEqual(response.data["start_date"], "2026-01-01")
        self.assertEqual(response.data["end_date"], "2026-02-01")
        self.assertTrue(response.data["created_at"])

        detail = self.client.get(f"{self.url}{version.pk}/")
        self.assertEqual(detail.status_code, status.HTTP_200_OK)
        self.assertEqual(detail.data["id"], version.pk)

    def test_create_without_active_flag_keeps_existing_active_version(self):
        response = self.client.post(
            self.url,
            {"version_string": "1.0.0", "start_date": "2026-01-01"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertFalse(response.data["is_current"])
        self.default.refresh_from_db()
        self.assertTrue(self.default.is_current)
        self.assertEqual(Version.objects.filter(is_current=True).count(), 1)

    def test_create_rejects_duplicate_version_string(self):
        self.create_version("1.0.0", "2026-01-01")

        response = self.client.post(
            self.url,
            {"version_string": "1.0.0", "start_date": "2026-02-01"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("version_string", response.data)

    def test_create_allows_missing_version_string(self):
        first = self.client.post(
            self.url,
            {
                "name": "First",
                "start_date": "2026-01-01",
                "end_date": "2026-02-01",
            },
            format="json",
        )
        second = self.client.post(
            self.url,
            {"name": "Second", "start_date": "2026-02-01"},
            format="json",
        )

        self.assertEqual(first.status_code, status.HTTP_201_CREATED, first.data)
        self.assertEqual(second.status_code, status.HTTP_201_CREATED, second.data)
        self.assertIsNone(first.data["version_string"])
        self.assertIsNone(second.data["version_string"])

    def test_create_current_version_replaces_existing_current(self):
        old = self.create_version(
            "1.0.0", "2026-01-01", end_date=date(2026, 2, 1), is_current=True
        )

        response = self.client.post(
            self.url,
            {
                "version_string": "2.0.0",
                "start_date": "2026-02-01",
                "is_current": True,
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        old.refresh_from_db()
        self.assertFalse(old.is_current)
        self.assertTrue(Version.objects.get(pk=response.data["id"]).is_current)

    def test_create_allows_versions_to_share_a_boundary_date(self):
        self.create_version(
            "1.0",
            "2026-12-13",
            end_date=date(2026, 12, 17),
        )

        response = self.client.post(
            self.url,
            {
                "version_string": "1.1",
                "start_date": "2026-12-17",
                "end_date": "2026-12-21",
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)

    def test_create_rejects_overlaps_beyond_shared_boundary(self):
        self.create_version(
            "1.2",
            "2026-12-22",
            end_date=date(2026, 12, 25),
        )

        response = self.client.post(
            self.url,
            {
                "version_string": "next",
                "start_date": "2026-12-23",
                "end_date": "2026-12-28",
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("start_date", response.data)

    def test_get_all_can_filter_by_status(self):
        active = self.create_version(
            "1.0.0", "2026-01-01", end_date=date(2026, 2, 1), is_current=True
        )
        inactive = self.create_version("2.0.0", "2026-02-01")

        active_response = self.client.get(self.url, {"status": "active"})
        inactive_response = self.client.get(self.url, {"status": "inactive"})

        self.assertEqual([item["id"] for item in active_response.data], [active.pk])
        self.assertCountEqual(
            [item["id"] for item in inactive_response.data],
            [self.default.pk, inactive.pk],
        )

    def test_get_all_can_filter_by_name_and_version_string(self):
        matching = self.create_version(
            "2.1.0",
            "2026-01-01",
            end_date=date(2026, 2, 1),
            name="Spring release",
        )
        self.create_version(
            None,
            "2026-02-01",
            end_date=date(2026, 3, 1),
            name="Spring beta",
        )
        self.create_version(
            "3.0.0",
            "2026-03-01",
            name="Summer release",
        )

        by_name = self.client.get(self.url, {"name": "SPRING"})
        by_version = self.client.get(self.url, {"version_string": "2.1"})
        combined = self.client.get(
            self.url,
            {"name": "release", "version_string": "2.1"},
        )

        self.assertEqual(len(by_name.data), 2)
        self.assertEqual([item["id"] for item in by_version.data], [matching.pk])
        self.assertEqual([item["id"] for item in combined.data], [matching.pk])

    def test_get_all_rejects_unknown_status(self):
        response = self.client.get(self.url, {"status": "past"})

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("status", response.data)

    def test_get_all_date_interval_includes_versions_on_both_boundaries(self):
        earlier = self.create_version(
            "0.9", "2026-12-10", end_date=date(2026, 12, 16)
        )
        first = self.create_version(
            "1.0", "2026-12-13", end_date=date(2026, 12, 17)
        )
        second = self.create_version(
            "1.1", "2026-12-17", end_date=date(2026, 12, 21)
        )
        third = self.create_version(
            "1.2", "2026-12-21", end_date=date(2026, 12, 25)
        )
        outside = self.create_version(
            "1.3", "2026-12-26", end_date=date(2026, 12, 28)
        )

        response = self.client.get(
            self.url,
            {"start_date": "2026-12-17", "end_date": "2026-12-21"},
        )
        start_only_response = self.client.get(
            self.url,
            {"start_date": "2026-12-17"},
        )
        end_only_response = self.client.get(
            self.url,
            {"end_date": "2026-12-21"},
        )
        outside_response = self.client.get(
            self.url,
            {"start_date": "2026-12-29", "end_date": "2026-12-30"},
        )

        self.assertEqual(
            [item["id"] for item in response.data],
            [first.pk, second.pk, third.pk],
        )
        self.assertNotIn(outside.pk, [item["id"] for item in response.data])
        self.assertEqual(outside_response.data, [])
        self.assertEqual(
            [item["id"] for item in start_only_response.data],
            [first.pk, second.pk, third.pk, outside.pk],
        )
        self.assertEqual(
            [item["id"] for item in end_only_response.data],
            [self.default.pk, earlier.pk, first.pk, second.pk, third.pk],
        )

    def test_get_all_date_interval_rejects_invalid_date(self):
        response = self.client.get(
            self.url,
            {"start_date": "2026-02-30", "end_date": "2026-03-01"},
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("start_date", response.data)

    def test_get_all_date_interval_rejects_end_before_start(self):
        response = self.client.get(
            self.url,
            {"start_date": "2026-03-01", "end_date": "2026-02-01"},
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("end_date", response.data)

    def test_patch_updates_version_and_switches_current(self):
        old = self.create_version(
            "1.0.0", "2026-01-01", end_date=date(2026, 2, 1), is_current=True
        )
        new = self.create_version("2.0.0", "2026-02-01")

        response = self.client.patch(
            f"{self.url}{new.pk}/",
            {"name": "Second release", "is_current": True},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        old.refresh_from_db()
        new.refresh_from_db()
        self.assertFalse(old.is_current)
        self.assertTrue(new.is_current)
        self.assertEqual(new.name, "Second release")

    def test_patch_rejects_overlaps_beyond_shared_boundary(self):
        self.create_version(
            "1.2", "2026-12-22", end_date=date(2026, 12, 25)
        )
        second = self.create_version("next", "2026-12-28")

        response = self.client.patch(
            f"{self.url}{second.pk}/",
            {"start_date": "2026-12-23"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("start_date", response.data)
        second.refresh_from_db()
        self.assertEqual(second.start_date, date(2026, 12, 28))

    def test_delete_version(self):
        self.create_version(
            "0.9.0",
            "2025-01-01",
            end_date=date(2025, 1, 1),
            is_current=True,
        )
        version = self.create_version("1.0.0", "2026-01-01")

        response = self.client.delete(f"{self.url}{version.pk}/")

        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(Version.objects.filter(pk=version.pk).exists())
        self.assertEqual(
            self.client.get(f"{self.url}{version.pk}/").status_code,
            status.HTTP_404_NOT_FOUND,
        )

    def test_put_is_not_allowed(self):
        version = self.create_version("1.0.0", "2026-01-01")

        response = self.client.put(
            f"{self.url}{version.pk}/",
            {"version_string": "1.0.0", "start_date": "2026-01-01"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)


class DefaultVersionApiTests(APITestCase):
    url = "/api/versions/"

    def setUp(self):
        self.default = Version.objects.get(is_default=True)

    def test_initial_version_is_seeded_active_on_setup_date(self):
        self.assertEqual(self.default.version_string, "INITIAL")
        self.assertEqual(self.default.name, "Default version")
        self.assertEqual(self.default.start_date, timezone.localdate())
        self.assertIsNone(self.default.end_date)
        self.assertTrue(self.default.is_current)
        self.assertEqual(Version.objects.filter(is_current=True).count(), 1)

    def test_default_version_is_editable_but_cannot_be_deleted(self):
        update = self.client.patch(
            f"{self.url}{self.default.pk}/",
            {"name": "Initial baseline", "is_default": False},
            format="json",
        )
        deletion = self.client.delete(f"{self.url}{self.default.pk}/")

        self.assertEqual(update.status_code, status.HTTP_200_OK, update.data)
        self.assertTrue(update.data["is_default"])
        self.assertEqual(update.data["name"], "Initial baseline")
        self.assertEqual(deletion.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertTrue(Version.objects.filter(pk=self.default.pk).exists())

    def test_only_active_version_cannot_be_deactivated(self):
        response = self.client.patch(
            f"{self.url}{self.default.pk}/",
            {"is_current": False},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.default.refresh_from_db()
        self.assertTrue(self.default.is_current)

    def test_switching_active_version_preserves_exactly_one_active(self):
        setup_date = self.default.start_date
        end_default = self.client.patch(
            f"{self.url}{self.default.pk}/",
            {"end_date": setup_date.isoformat()},
            format="json",
        )
        self.assertEqual(end_default.status_code, status.HTTP_200_OK, end_default.data)

        new_version = self.client.post(
            self.url,
            {
                "version_string": "1.0.0",
                "start_date": setup_date.isoformat(),
                "is_current": True,
            },
            format="json",
        )
        self.assertEqual(
            new_version.status_code, status.HTTP_201_CREATED, new_version.data
        )
        self.default.refresh_from_db()
        self.assertFalse(self.default.is_current)
        self.assertTrue(self.default.is_default)
        self.assertEqual(Version.objects.filter(is_current=True).count(), 1)

        deactivate = self.client.patch(
            f"{self.url}{new_version.data['id']}/",
            {"is_current": False},
            format="json",
        )
        delete_active = self.client.delete(
            f"{self.url}{new_version.data['id']}/"
        )
        delete_default = self.client.delete(f"{self.url}{self.default.pk}/")

        self.assertEqual(deactivate.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(delete_active.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(delete_default.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(Version.objects.filter(is_current=True).count(), 1)
