from datetime import date, timedelta
from unittest.mock import patch

from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from tickets.models import Ticket
from users.models import User

from .models import Sprint


def next_sprint_start():
    latest_end = Sprint.objects.order_by("-end_date").values_list(
        "end_date", flat=True
    ).first()
    start = timezone.localdate() + timedelta(days=1)
    if latest_end is not None and latest_end >= start:
        start = latest_end + timedelta(days=1)
    return start


class SprintListApiTests(APITestCase):
    def test_lists_sprints_by_start_date(self):
        earlier_start = next_sprint_start()
        later = Sprint.objects.create(
            name="Later",
            start_date=earlier_start + timedelta(days=28),
            end_date=earlier_start + timedelta(days=41),
        )
        earlier = Sprint.objects.create(
            name="Earlier",
            start_date=earlier_start,
            end_date=earlier_start + timedelta(days=13),
        )
        fixed = Sprint.objects.get(name="Sprint 1")

        response = self.client.get("/api/sprints/")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            [sprint["id"] for sprint in response.data],
            [fixed.pk, earlier.pk, later.pk],
        )
        self.assertEqual(
            set(response.data[0]),
            {"id", "name", "start_date", "end_date", "goal", "status", "unfinished_count"},
        )

    def test_create_sprint(self):
        start_date = next_sprint_start()
        response = self.client.post(
            "/api/sprints/",
            {
                "name": "Sprint 2",
                "start_date": start_date.isoformat(),
                "end_date": (start_date + timedelta(days=13)).isoformat(),
                "goal": "Ship the next increment",
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        sprint = Sprint.objects.get(pk=response.data["id"])
        self.assertEqual(sprint.name, "Sprint 2")
        self.assertEqual(sprint.goal, "Ship the next increment")

    def test_create_rejects_start_date_in_the_past(self):
        today = date(2026, 1, 15)
        with patch("django.utils.timezone.localdate", return_value=today):
            response = self.client.post(
                "/api/sprints/",
                {
                    "name": "Past start",
                    "start_date": "2026-01-14",
                    "end_date": "2026-01-27",
                },
                format="json",
            )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("start_date", response.data)
        self.assertFalse(Sprint.objects.filter(name="Past start").exists())

    def test_create_allows_start_date_today(self):
        today = date(2027, 1, 15)
        with patch("django.utils.timezone.localdate", return_value=today):
            response = self.client.post(
                "/api/sprints/",
                {
                    "name": "Starts today",
                    "start_date": "2027-01-15",
                    "end_date": "2027-01-28",
                },
                format="json",
            )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

    def test_create_rejects_end_date_before_start_date(self):
        start_date = next_sprint_start()
        response = self.client.post(
            "/api/sprints/",
            {
                "name": "Invalid sprint",
                "start_date": start_date.isoformat(),
                "end_date": (start_date - timedelta(days=1)).isoformat(),
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("end_date", response.data)
        self.assertFalse(Sprint.objects.filter(name="Invalid sprint").exists())

    def test_create_rejects_overlapping_dates(self):
        start_date = next_sprint_start()
        Sprint.objects.create(
            name="Existing",
            start_date=start_date,
            end_date=start_date + timedelta(days=13),
        )

        response = self.client.post(
            "/api/sprints/",
            {
                "name": "Overlapping",
                "start_date": (start_date + timedelta(days=7)).isoformat(),
                "end_date": (start_date + timedelta(days=20)).isoformat(),
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("start_date", response.data)

    def test_database_rejects_overlapping_dates(self):
        start_date = next_sprint_start()
        Sprint.objects.create(
            name="Existing",
            start_date=start_date,
            end_date=start_date + timedelta(days=13),
        )

        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Sprint.objects.create(
                    name="Database overlap",
                    start_date=start_date + timedelta(days=13),
                    end_date=start_date + timedelta(days=20),
                )


class SprintDetailApiTests(APITestCase):
    def setUp(self):
        self.start_date = next_sprint_start()
        self.sprint = Sprint.objects.create(
            name="Sprint 2",
            start_date=self.start_date,
            end_date=self.start_date + timedelta(days=13),
            goal="Original goal",
        )
        self.url = f"/api/sprints/{self.sprint.pk}/"

    def test_get_sprint(self):
        response = self.client.get(self.url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["name"], "Sprint 2")
        self.assertEqual(response.data["goal"], "Original goal")

    def test_patch_sprint(self):
        response = self.client.patch(self.url, {"goal": "Updated goal"}, format="json")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.sprint.refresh_from_db()
        self.assertEqual(self.sprint.goal, "Updated goal")
        self.assertEqual(self.sprint.name, "Sprint 2")

    def test_current_sprint_can_edit_name_end_date_and_goal(self):
        today = date(2026, 1, 15)
        sprint = Sprint.objects.create(
            name="Current",
            start_date=date(2026, 1, 12),
            end_date=date(2026, 1, 20),
        )

        with patch("django.utils.timezone.localdate", return_value=today):
            response = self.client.patch(
                f"/api/sprints/{sprint.pk}/",
                {
                    "name": "Renamed",
                    "start_date": "2026-01-12",
                    "end_date": "2026-01-21",
                    "goal": "Updated current goal",
                },
                format="json",
            )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        sprint.refresh_from_db()
        self.assertEqual(sprint.name, "Renamed")
        self.assertEqual(sprint.start_date, date(2026, 1, 12))
        self.assertEqual(sprint.end_date, date(2026, 1, 21))
        self.assertEqual(sprint.goal, "Updated current goal")

    def test_current_sprint_cannot_end_before_today(self):
        today = date(2026, 1, 15)
        sprint = Sprint.objects.create(
            name="Current",
            start_date=date(2026, 1, 12),
            end_date=date(2026, 1, 20),
        )

        with patch("django.utils.timezone.localdate", return_value=today):
            response = self.client.patch(
                f"/api/sprints/{sprint.pk}/",
                {"end_date": "2026-01-14"},
                format="json",
            )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("end_date", response.data)

    def test_current_sprint_start_date_cannot_be_changed(self):
        today = date(2026, 1, 15)
        sprint = Sprint.objects.create(
            name="Current",
            start_date=date(2026, 1, 12),
            end_date=date(2026, 1, 20),
        )

        with patch("django.utils.timezone.localdate", return_value=today):
            response = self.client.patch(
                f"/api/sprints/{sprint.pk}/",
                {"start_date": "2026-01-13"},
                format="json",
            )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("start_date", response.data)
        sprint.refresh_from_db()
        self.assertEqual(sprint.start_date, date(2026, 1, 12))

    def test_current_sprint_cannot_be_deleted(self):
        today = date(2026, 1, 15)
        sprint = Sprint.objects.create(
            name="Current",
            start_date=date(2026, 1, 12),
            end_date=date(2026, 1, 20),
        )

        with patch("django.utils.timezone.localdate", return_value=today):
            response = self.client.delete(f"/api/sprints/{sprint.pk}/")

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertTrue(Sprint.objects.filter(pk=sprint.pk).exists())

    def test_past_sprints_cannot_be_edited_or_deleted(self):
        today = date(2026, 1, 15)
        sprint = Sprint.objects.create(
            name="Past",
            start_date=date(2026, 1, 1),
            end_date=date(2026, 1, 7),
        )

        with patch("django.utils.timezone.localdate", return_value=today):
            edit_response = self.client.patch(
                f"/api/sprints/{sprint.pk}/", {"name": "Changed"}, format="json"
            )
            delete_response = self.client.delete(f"/api/sprints/{sprint.pk}/")

        self.assertEqual(edit_response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(delete_response.status_code, status.HTTP_400_BAD_REQUEST)
        sprint.refresh_from_db()
        self.assertEqual(sprint.name, "Past")

    def test_future_sprint_can_be_deleted_and_its_tickets_go_to_the_backlog(self):
        ticket = Ticket.objects.create(
            type=Ticket.Type.STORY,
            title="Planned ticket",
            priority=1,
            sprint=self.sprint,
            created_by=User.objects.get(username="po"),
        )

        response = self.client.delete(self.url)

        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(Sprint.objects.filter(pk=self.sprint.pk).exists())
        ticket.refresh_from_db()
        self.assertIsNone(ticket.sprint)

    def test_patch_rejects_moving_start_date_into_the_past(self):
        response = self.client.patch(
            f"/api/sprints/{self.sprint.pk}/",
            {"start_date": (timezone.localdate() - timedelta(days=1)).isoformat()},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("start_date", response.data)
        self.sprint.refresh_from_db()
        self.assertEqual(self.sprint.start_date, self.start_date)

    def test_patch_rejects_invalid_date_range(self):
        response = self.client.patch(
            self.url,
            {"start_date": (self.start_date + timedelta(days=14)).isoformat()},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("end_date", response.data)
        self.sprint.refresh_from_db()
        self.assertEqual(self.sprint.start_date, self.start_date)

    def test_put_is_not_allowed(self):
        response = self.client.put(self.url, {}, format="json")

        self.assertEqual(response.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)

    def test_unknown_sprint_is_404(self):
        response1 = self.client.get("/api/sprints/-1/")

        self.assertEqual(response1.status_code, status.HTTP_404_NOT_FOUND)

class SprintCreateCopiesTeamsTests(APITestCase):
    """A new sprint starts with the active teams that are in new sprints, and
    puts the Developers in their default team."""

    def setUp(self):
        from django.contrib.auth import get_user_model
        from teams.models import Team, TeamMembership, TeamSprint

        User = get_user_model()
        self.User = User
        self.Membership = TeamMembership
        self.previous = Sprint.objects.get(name="Sprint 1")
        self.team = Team.objects.create(name="Backend")
        TeamSprint.objects.create(team=self.team, sprint=self.previous)
        self.ana = User.objects.create_user(username="ana", default_team=self.team)
        self.ben = User.objects.create_user(username="ben", default_team=self.team)
        TeamMembership.objects.create(
            user=self.ana, team=self.team, sprint=self.previous,
            role=TeamMembership.Role.SCRUM_MASTER,
        )
        TeamMembership.objects.create(user=self.ben, team=self.team, sprint=self.previous)

    def create_next_sprint(self):
        start = next_sprint_start()
        response = self.client.post(
            "/api/sprints/",
            {
                "name": "Next",
                "start_date": start.isoformat(),
                "end_date": (start + timedelta(days=13)).isoformat(),
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        return Sprint.objects.get(pk=response.data["id"])

    def members(self, sprint):
        return sorted(
            self.Membership.objects.filter(sprint=sprint).values_list(
                "user__username", flat=True
            )
        )

    def remove_ben(self, sprint, apply_to):
        membership = self.Membership.objects.get(sprint=sprint, user=self.ben)
        response = self.client.delete(
            f"/api/memberships/{membership.pk}/?apply_to={apply_to}"
        )
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)

    def add_cara(self, sprint, **apply_to):
        cara = self.User.objects.create_user(username="cara")
        response = self.client.post("/api/memberships/", {
            "user": cara.pk, "team": self.team.pk, "sprint": sprint.pk, **apply_to,
        }, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

    def test_new_sprint_copies_teams_but_not_the_scrum_master(self):
        sprint = self.create_next_sprint()

        copied = {
            (m.user.username, m.team.name, m.role)
            for m in self.Membership.objects.filter(sprint=sprint)
        }
        self.assertEqual(copied, {
            ("ana", "Backend", "DEVELOPER"),
            ("ben", "Backend", "DEVELOPER"),
        })
        # The previous sprint is not changed.
        self.assertEqual(self.Membership.objects.filter(sprint=self.previous).count(), 2)
        self.assertEqual(
            self.Membership.objects.get(sprint=self.previous, user=self.ana).role,
            "SCRUM_MASTER",
        )

    def test_inactive_users_and_teams_are_not_copied(self):
        self.ben.is_active = False
        self.ben.save()

        sprint = self.create_next_sprint()

        self.assertEqual(
            list(self.Membership.objects.filter(sprint=sprint).values_list("user__username", flat=True)),
            ["ana"],
        )

    def test_removing_only_for_one_sprint_is_not_carried_over(self):
        middle = self.create_next_sprint()
        self.remove_ben(middle, "sprint")

        sprint = self.create_next_sprint()

        self.assertEqual(self.members(middle), ["ana"])
        self.assertEqual(self.members(sprint), ["ana", "ben"])

    def test_removing_for_following_sprints_is_carried_over(self):
        middle = self.create_next_sprint()
        self.remove_ben(middle, "following")

        sprint = self.create_next_sprint()

        self.assertEqual(self.members(sprint), ["ana"])

    def test_adding_only_for_one_sprint_is_not_carried_over(self):
        middle = self.create_next_sprint()
        self.add_cara(middle)

        sprint = self.create_next_sprint()

        self.assertEqual(self.members(middle), ["ana", "ben", "cara"])
        self.assertEqual(self.members(sprint), ["ana", "ben"])

    def test_adding_for_following_sprints_is_carried_over(self):
        middle = self.create_next_sprint()
        self.add_cara(middle, apply_to="following")

        sprint = self.create_next_sprint()

        self.assertEqual(self.members(sprint), ["ana", "ben", "cara"])

    def test_first_sprint_starts_with_the_teams_in_new_sprints(self):
        from teams.models import Team, TeamSprint

        Team.objects.create(name="One sprint", in_new_sprints=False)
        self.Membership.objects.all().delete()
        Sprint.objects.all().delete()

        sprint = self.create_next_sprint()

        self.assertEqual(
            list(TeamSprint.objects.filter(sprint=sprint).values_list("team__name", flat=True)),
            ["Backend"],
        )
        self.assertEqual(self.members(sprint), ["ana", "ben"])

    def test_default_refined_capacity_is_used(self):
        from teams.models import TeamSprintCapacity

        self.team.default_refined_points = 15
        self.team.save()

        sprint = self.create_next_sprint()

        self.assertEqual(
            TeamSprintCapacity.objects.get(team=self.team, sprint=sprint).refined_points,
            15,
        )

    def refine(self, sprint, apply_to):
        response = self.client.put(f"/api/teams/{self.team.pk}/capacity/", {
            "sprint": sprint.pk, "refined_points": 15, "apply_to": apply_to,
        }, format="json")
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_refining_only_for_one_sprint_is_not_carried_over(self):
        from teams.models import TeamSprintCapacity

        middle = self.create_next_sprint()
        self.refine(middle, "sprint")

        sprint = self.create_next_sprint()

        self.assertFalse(TeamSprintCapacity.objects.filter(sprint=sprint).exists())

    def test_refining_for_following_sprints_is_carried_over(self):
        from teams.models import TeamSprintCapacity

        middle = self.create_next_sprint()
        self.refine(middle, "following")

        sprint = self.create_next_sprint()

        self.assertEqual(
            TeamSprintCapacity.objects.get(team=self.team, sprint=sprint).refined_points,
            15,
        )

    def test_calculated_capacity_stays_calculated(self):
        from teams.models import TeamSprintCapacity

        sprint = self.create_next_sprint()

        self.assertFalse(TeamSprintCapacity.objects.filter(sprint=sprint).exists())

    def test_refined_capacity_of_a_deleted_team_is_not_copied(self):
        from teams.models import TeamSprintCapacity

        self.team.default_refined_points = 15
        self.team.is_active = False
        self.team.save()

        sprint = self.create_next_sprint()

        self.assertFalse(TeamSprintCapacity.objects.filter(sprint=sprint).exists())



class SprintStatusApiTests(APITestCase):
    def setUp(self):
        self.sprint = Sprint.objects.create(
            name="Status sprint",
            start_date=date(2030, 3, 4),
            end_date=date(2030, 3, 17),
        )
        self.url = f"/api/sprints/{self.sprint.pk}/"

    def get_status_on(self, today):
        with patch("django.utils.timezone.localdate", return_value=today):
            response = self.client.get(self.url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        return response.data["status"]

    def test_sprint_before_start_date_is_planning(self):
        self.assertEqual(self.get_status_on(date(2030, 3, 3)), "Planning")

    def test_sprint_on_start_date_is_active(self):
        self.assertEqual(self.get_status_on(date(2030, 3, 4)), "Active")

    def test_sprint_on_end_date_is_active(self):
        self.assertEqual(self.get_status_on(date(2030, 3, 17)), "Active")

    def test_sprint_after_end_date_is_finished(self):
        self.assertEqual(self.get_status_on(date(2030, 3, 18)), "Finished")

    def test_list_returns_status_for_every_sprint(self):
        with patch("django.utils.timezone.localdate", return_value=date(2030, 3, 10)):
            response = self.client.get("/api/sprints/")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        statuses = {sprint["id"]: sprint["status"] for sprint in response.data}
        self.assertEqual(statuses[self.sprint.pk], "Active")
        self.assertEqual(statuses[Sprint.objects.get(name="Sprint 1").pk], "Finished")

    def test_status_is_read_only(self):
        response = self.client.patch(
            self.url, {"status": "Finished", "goal": "New goal"}, format="json"
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["goal"], "New goal")
        self.assertEqual(response.data["status"], "Planning")