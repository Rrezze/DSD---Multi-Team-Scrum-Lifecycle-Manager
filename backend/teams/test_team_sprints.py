from datetime import timedelta

from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase

from sprints.models import Sprint

from .models import Team, TeamMembership, TeamSprint, TeamSprintCapacity
from .test_sprint_fixtures import create_lifecycle_sprints

User = get_user_model()


class TeamSprintApiTests(APITestCase):
    """A team is part of a sprint only where it has a TeamSprint row, so
    creating or deleting a team in one sprint doesn't change the others
    (TEAM-5a)."""

    def setUp(self):
        self.past, self.current, self.future = create_lifecycle_sprints()
        self.later = Sprint.objects.create(
            name="Later",
            start_date=self.future.end_date + timedelta(days=1),
            end_date=self.future.end_date + timedelta(days=14),
        )
        self.ana = User.objects.create_user(username="ana")

    def team_in(self, *sprints, name="Team A"):
        """A team that is part of these sprints, with ana as a member."""
        team = Team.objects.create(name=name)
        for sprint in sprints:
            TeamSprint.objects.create(team=team, sprint=sprint)
            TeamMembership.objects.create(user=self.ana, team=team, sprint=sprint)
        return team

    def team_names(self, sprint):
        response = self.client.get(f"/api/teams/?sprint={sprint.pk}")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        return [team["name"] for team in response.data]

    def create(self, sprint, apply_to=None, name="Team New"):
        body = {"name": name, "sprint": sprint.pk}
        if apply_to is not None:
            body["apply_to"] = apply_to
        return self.client.post("/api/teams/", body, format="json")

    def delete(self, team, sprint, apply_to=None):
        url = f"/api/teams/{team.pk}/?sprint={sprint.pk}"
        if apply_to is not None:
            url += f"&apply_to={apply_to}"
        return self.client.delete(url)

    # Creating a team

    def test_new_team_is_only_in_its_sprint(self):
        response = self.create(self.future)
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertNotIn("sprint", response.data)
        self.assertEqual(self.team_names(self.future), ["Team New"])
        self.assertEqual(self.team_names(self.current), [])
        self.assertEqual(self.team_names(self.later), [])

    def test_new_team_with_following_is_also_in_later_sprints(self):
        self.create(self.current, apply_to="following")
        self.assertEqual(self.team_names(self.past), [])
        for sprint in (self.current, self.future, self.later):
            self.assertEqual(self.team_names(sprint), ["Team New"])

    def test_team_cant_be_created_in_an_ended_sprint(self):
        response = self.create(self.past)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("sprint", response.data)
        self.assertFalse(Team.objects.filter(name="Team New").exists())

    def test_adding_a_member_puts_the_team_in_that_sprint(self):
        team = Team.objects.create(name="Team A")
        response = self.client.post("/api/memberships/", {
            "user": self.ana.pk, "team": team.pk, "sprint": self.current.pk,
            "apply_to": "following",
        }, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(self.team_names(self.current), ["Team A"])
        # Only that sprint, also with following.
        self.assertEqual(self.team_names(self.future), [])
        self.assertEqual(self.team_names(self.later), [])

    # Deleting a team

    def test_delete_only_this_sprint_keeps_the_other_sprints(self):
        team = self.team_in(self.past, self.current, self.future, self.later)
        TeamSprintCapacity.objects.create(team=team, sprint=self.future, refined_points=5)

        response = self.delete(team, self.future)
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertEqual(self.team_names(self.future), [])
        for sprint in (self.past, self.current, self.later):
            self.assertEqual(self.team_names(sprint), ["Team A"])
        self.assertFalse(
            TeamMembership.objects.filter(team=team, sprint=self.future).exists()
        )
        self.assertFalse(TeamSprintCapacity.objects.filter(team=team).exists())
        team.refresh_from_db()
        self.assertTrue(team.is_active)

    def test_delete_with_following_keeps_past_and_earlier_sprints(self):
        team = self.team_in(self.past, self.current, self.future, self.later)

        self.delete(team, self.future, apply_to="following")
        self.assertEqual(self.team_names(self.past), ["Team A"])
        self.assertEqual(self.team_names(self.current), ["Team A"])
        self.assertEqual(self.team_names(self.future), [])
        self.assertEqual(self.team_names(self.later), [])
        team.refresh_from_db()
        self.assertTrue(team.is_active)

    def test_team_left_in_no_open_sprint_is_deactivated(self):
        team = self.team_in(self.past, self.current, self.future)

        self.delete(team, self.current, apply_to="following")
        team.refresh_from_db()
        self.assertFalse(team.is_active)
        # Still shown in the past sprint, and its name can be used again.
        self.assertEqual(self.team_names(self.past), ["Team A"])
        response = self.create(self.current, name="Team A")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

    def test_delete_without_sprint_removes_every_open_sprint(self):
        team = self.team_in(self.past, self.current, self.future)

        response = self.client.delete(f"/api/teams/{team.pk}/")
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertEqual(self.team_names(self.past), ["Team A"])
        self.assertEqual(self.team_names(self.current), [])
        self.assertEqual(self.team_names(self.future), [])
        team.refresh_from_db()
        self.assertFalse(team.is_active)

    def test_team_cant_be_deleted_from_an_ended_sprint(self):
        team = self.team_in(self.past, self.current)
        response = self.delete(team, self.past)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self.team_names(self.past), ["Team A"])

    def test_delete_with_a_wrong_apply_to_is_rejected(self):
        team = self.team_in(self.current)
        response = self.delete(team, self.current, apply_to="all")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self.team_names(self.current), ["Team A"])

    # Empty teams and new sprints

    def test_team_without_members_stays_in_the_sprint(self):
        team = self.team_in(self.current)
        membership = TeamMembership.objects.get(team=team, sprint=self.current)
        self.client.delete(f"/api/memberships/{membership.pk}/")
        self.assertEqual(self.team_names(self.current), ["Team A"])

    def test_new_sprint_starts_with_the_teams_in_new_sprints(self):
        self.team_in(self.later, name="Team A")
        empty = Team.objects.create(name="Team Empty")
        TeamSprint.objects.create(team=empty, sprint=self.later)
        # In the sprint before, but not in new sprints.
        one_sprint = Team.objects.create(name="Team One Sprint", in_new_sprints=False)
        TeamSprint.objects.create(team=one_sprint, sprint=self.later)

        start = self.later.end_date + timedelta(days=1)
        response = self.client.post("/api/sprints/", {
            "name": "Newest",
            "start_date": start.isoformat(),
            "end_date": (start + timedelta(days=13)).isoformat(),
        }, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        newest = Sprint.objects.get(name="Newest")
        self.assertEqual(self.team_names(newest), ["Team A", "Team Empty"])