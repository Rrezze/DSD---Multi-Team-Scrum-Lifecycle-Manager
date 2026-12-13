from datetime import date

from rest_framework import status

from .test_capacity import CapacityApiTestBase, User


class TeamAvailabilityApiTests(CapacityApiTestBase):
    """Availability in % of the sprint (TEAM-8). The sprint has 10 working
    days (Mon 30 Nov - Sun 13 Dec 2026)."""

    def availability(self, sprint=None):
        sprint = sprint or self.sprint
        response = self.client.get(f"/api/teams/availability/?sprint={sprint.pk}")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        return {row["user"]: row["availability_percent"] for row in response.data}

    def test_available_the_whole_sprint_is_100(self):
        self.assertEqual(self.availability()[self.luka.pk], 100)

    def test_days_off_lower_the_percentage(self):
        # 5 of 10 working days off
        self.absent(self.luka, date(2026, 11, 30), date(2026, 12, 4))
        self.assertEqual(self.availability()[self.luka.pk], 50)

    def test_partial_day_counts_its_hours(self):
        # 4 of 80 working hours off
        self.absent(self.luka, date(2026, 12, 1), date(2026, 12, 1), hours=4)
        self.assertEqual(self.availability()[self.luka.pk], 95)

    def test_developers_not_in_a_team_are_included(self):
        nina = User.objects.create_user(username="nina")
        self.assertEqual(self.availability()[nina.pk], 100)

    def test_only_developers_are_listed(self):
        manager = User.objects.create_user(username="boss", role=User.Role.ENGINEERING_MANAGER)
        self.assertNotIn(manager.pk, self.availability())

    def test_deleted_member_of_the_sprint_is_still_listed(self):
        self.luka.is_active = False
        self.luka.save()
        self.assertIn(self.luka.pk, self.availability())

    def test_sprint_is_required(self):
        response = self.client.get("/api/teams/availability/")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("sprint", response.data)

    def test_unknown_sprint_is_404(self):
        response = self.client.get("/api/teams/availability/?sprint=9999")
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)