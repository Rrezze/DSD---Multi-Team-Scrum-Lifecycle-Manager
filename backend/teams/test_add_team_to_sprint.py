from datetime import timedelta

from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase

from sprints.models import Sprint

from .models import Team, TeamMembership, TeamSprint
from .test_sprint_fixtures import create_lifecycle_sprints

User = get_user_model()


class AddTeamToSprintApiTests(APITestCase):
    """POST /teams/<id>/sprints/ adds an existing team to a sprint (S5-U5b)."""

    def setUp(self):
        self.past, self.current, self.future = create_lifecycle_sprints()
        self.team = Team.objects.create(name="Team A")

    def add(self, sprint, team=None, **body):
        team = team or self.team
        return self.client.post(
            f"/api/teams/{team.pk}/sprints/", {"sprint": sprint.pk, **body},
            format="json",
        )

    def members(self, sprint, team=None):
        return sorted(
            TeamMembership.objects.filter(
                team=team or self.team, sprint=sprint
            ).values_list("user__username", flat=True)
        )

    def test_add_active_team_without_members(self):
        User.objects.create_user(username="ana", default_team=self.team)

        response = self.add(self.current, with_members=False)

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["team"]["id"], self.team.pk)
        self.assertEqual(response.data["members_added"], 0)
        self.assertEqual(self.members(self.current), [])
        # Like creating a team: in this sprint and the ones after it.
        self.assertTrue(TeamSprint.objects.filter(team=self.team, sprint=self.current).exists())
        self.assertTrue(TeamSprint.objects.filter(team=self.team, sprint=self.future).exists())
        self.assertFalse(TeamSprint.objects.filter(team=self.team, sprint=self.past).exists())

    def test_members_come_from_default_team(self):
        User.objects.create_user(username="ana", default_team=self.team)
        User.objects.create_user(username="ben", default_team=self.team)
        User.objects.create_user(username="cara")
        User.objects.create_user(
            username="dan", default_team=self.team, role=User.Role.PRODUCT_OWNER
        )

        response = self.add(self.current)

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["members_added"], 2)
        self.assertEqual(self.members(self.current), ["ana", "ben"])
        self.assertEqual(self.members(self.future), [])

    def test_members_fall_back_to_the_last_earlier_sprint(self):
        ana = User.objects.create_user(username="ana")
        ben = User.objects.create_user(username="ben", is_active=False)
        TeamMembership.objects.create(user=ana, team=self.team, sprint=self.past)
        TeamMembership.objects.create(user=ben, team=self.team, sprint=self.past)

        response = self.add(self.future)

        self.assertEqual(response.data["members_added"], 1)
        self.assertEqual(self.members(self.future), ["ana"])

    def test_user_already_in_another_team_is_skipped(self):
        other = Team.objects.create(name="Team B")
        User.objects.create_user(username="ana", default_team=self.team)
        ben = User.objects.create_user(username="ben", default_team=self.team)
        TeamMembership.objects.create(user=ben, team=other, sprint=self.current)

        response = self.add(self.current)

        self.assertEqual(response.data["members_added"], 1)
        self.assertEqual(self.members(self.current), ["ana"])
        self.assertEqual(self.members(self.current, team=other), ["ben"])

    def test_following_adds_members_to_later_sprints_and_sets_default_team(self):
        ana = User.objects.create_user(username="ana")
        TeamMembership.objects.create(user=ana, team=self.team, sprint=self.past)

        response = self.add(self.current, apply_to="following")

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(self.members(self.current), ["ana"])
        self.assertEqual(self.members(self.future), ["ana"])
        ana.refresh_from_db()
        self.assertEqual(ana.default_team, self.team)

    def test_members_added_counts_people_in_the_selected_sprint_only(self):
        later = Sprint.objects.create(
            name="Later",
            start_date=self.future.end_date + timedelta(days=1),
            end_date=self.future.end_date + timedelta(days=14),
        )
        User.objects.create_user(username="ana", default_team=self.team)
        User.objects.create_user(username="ben", default_team=self.team)

        response = self.add(self.current, apply_to="following")

        # Two people, each added to several sprints.
        self.assertEqual(response.data["members_added"], 2)
        self.assertEqual(self.members(self.future), ["ana", "ben"])
        self.assertEqual(self.members(later), ["ana", "ben"])

    def test_following_keeps_default_team_of_a_skipped_user(self):
        other = Team.objects.create(name="Team B")
        ana = User.objects.create_user(username="ana")
        ben = User.objects.create_user(username="ben", default_team=other)
        TeamMembership.objects.create(user=ana, team=self.team, sprint=self.past)
        TeamMembership.objects.create(user=ben, team=self.team, sprint=self.past)
        TeamMembership.objects.create(user=ben, team=other, sprint=self.current)

        response = self.add(self.current, apply_to="following")

        self.assertEqual(response.data["members_added"], 1)
        ana.refresh_from_db()
        ben.refresh_from_db()
        self.assertEqual(ana.default_team, self.team)
        # Skipped in this sprint, so their default team doesn't change.
        self.assertEqual(ben.default_team, other)

    def test_only_this_sprint_does_not_set_default_team(self):
        ana = User.objects.create_user(username="ana")
        TeamMembership.objects.create(user=ana, team=self.team, sprint=self.past)

        self.add(self.current, apply_to="sprint")

        self.assertEqual(self.members(self.current), ["ana"])
        self.assertEqual(self.members(self.future), [])
        ana.refresh_from_db()
        self.assertIsNone(ana.default_team)

    def test_inactive_team_is_made_active_again(self):
        self.team.is_active = False
        self.team.save()

        response = self.add(self.current)

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(response.data["team"]["is_active"])
        self.team.refresh_from_db()
        self.assertTrue(self.team.is_active)

    def test_inactive_team_with_a_taken_name_is_rejected(self):
        self.team.is_active = False
        self.team.save()
        Team.objects.create(name="team a")

        response = self.add(self.current)

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(
            response.data["name"],
            "There is already an active team called Team A. Rename one of them first.",
        )
        self.team.refresh_from_db()
        self.assertFalse(self.team.is_active)
        self.assertFalse(TeamSprint.objects.filter(team=self.team).exists())

    def test_ended_sprint_is_rejected(self):
        response = self.add(self.past)

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("sprint", response.data)
        self.assertFalse(TeamSprint.objects.filter(team=self.team).exists())

    def test_team_already_in_the_sprint_is_rejected(self):
        TeamSprint.objects.create(team=self.team, sprint=self.current)

        response = self.add(self.current)

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(response.data["sprint"], "This team is already in this sprint.")

    def test_unknown_sprint_is_rejected(self):
        response = self.client.post(
            f"/api/teams/{self.team.pk}/sprints/", {"sprint": 9999}, format="json"
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
