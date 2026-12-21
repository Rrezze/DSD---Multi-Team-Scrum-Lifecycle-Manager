from datetime import date

from rest_framework import status
from rest_framework.test import APITestCase

from .models import Version


class VersionApiTests(APITestCase):
    url = "/api/versions/"

    def create_version(self, version_string, start_date, **extra):
        return Version.objects.create(
            version_string=version_string,
            start_date=date.fromisoformat(start_date),
            **extra,
        )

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
        self.assertEqual([item["id"] for item in inactive_response.data], [inactive.pk])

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

    def test_get_all_date_interval_rejects_invalid_date(self):
        response = self.client.get(
            self.url,
            {"start_date": "2026-02-30", "end_date": "2026-03-01"},
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("start_date", response.data)

    def test_get_all_date_interval_requires_both_bounds(self):
        response = self.client.get(self.url, {"start_date": "2026-02-01"})

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("date", response.data)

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
