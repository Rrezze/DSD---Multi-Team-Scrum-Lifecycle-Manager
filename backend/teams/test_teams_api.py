from django.db import IntegrityError, transaction
from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase

from tickets.models import Ticket

from .models import Team, TeamMembership, TeamSprint
from .test_sprint_fixtures import create_lifecycle_sprints

User = get_user_model()


class TeamListApiTests(APITestCase):
    def test_empty_list(self):
        response = self.client.get("/api/teams/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data, [])

    def test_lists_all_teams_ordered_by_name(self):
        Team.objects.create(name="Team B", description="Backend")
        Team.objects.create(name="Team A")
        Team.objects.create(name="Old team", is_active=False)
        response = self.client.get("/api/teams/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual([t["name"] for t in response.data], ["Old team", "Team A", "Team B"])
        self.assertEqual(
            set(response.data[0].keys()),
            {"id", "name", "description", "is_active"},
        )
        self.assertFalse(response.data[0]["is_active"])
        self.assertEqual(response.data[2]["description"], "Backend")

    def test_filter_active_teams(self):
        Team.objects.create(name="Team A")
        Team.objects.create(name="Old team", is_active=False)
        active = self.client.get("/api/teams/?active=true")
        deleted = self.client.get("/api/teams/?active=false")
        self.assertEqual([t["name"] for t in active.data], ["Team A"])
        self.assertEqual([t["name"] for t in deleted.data], ["Old team"])

    def test_filter_active_rejects_other_values(self):
        response = self.client.get("/api/teams/?active=yes")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("active", response.data)


class TeamCreateApiTests(APITestCase):
    def test_create_team(self):
        response = self.client.post(
            "/api/teams/",
            {"name": "Team A", "description": "Backend"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        team = Team.objects.get(pk=response.data["id"])
        self.assertEqual(team.name, "Team A")
        self.assertEqual(team.description, "Backend")
        self.assertTrue(team.is_active)

    def test_only_name_is_required(self):
        response = self.client.post("/api/teams/", {"name": "Team A"}, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["description"], "")

    def test_name_is_trimmed(self):
        response = self.client.post("/api/teams/", {"name": "  Team A  "}, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["name"], "Team A")

    def test_missing_name_is_rejected(self):
        response = self.client.post("/api/teams/", {"description": "x"}, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("name", response.data)

    def test_blank_name_is_rejected(self):
        response = self.client.post("/api/teams/", {"name": "   "}, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("name", response.data)

    def test_duplicate_name_is_rejected_ignoring_case(self):
        Team.objects.create(name="Team A")
        response = self.client.post("/api/teams/", {"name": "team a"}, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("name", response.data)

    def test_deleted_teams_name_can_be_used_again(self):
        Team.objects.create(name="Team A", is_active=False)
        response = self.client.post("/api/teams/", {"name": "Team A"}, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(Team.objects.filter(name="Team A").count(), 2)

    def test_description_is_at_most_1000_characters(self):
        response = self.client.post(
            "/api/teams/", {"name": "Team A", "description": "x" * 1001}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("description", response.data)

        response = self.client.post(
            "/api/teams/", {"name": "Team A", "description": "x" * 500}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

    def test_edited_description_is_at_most_1000_characters(self):
        team = Team.objects.create(name="Team A")
        response = self.client.patch(
            f"/api/teams/{team.pk}/", {"description": "x" * 1001}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("description", response.data)

    def test_two_active_teams_cant_share_a_name_in_the_database(self):
        Team.objects.create(name="Team A")
        with self.assertRaises(IntegrityError), transaction.atomic():
            Team.objects.create(name="TEAM A")

    def test_is_active_cannot_be_set(self):
        response = self.client.post(
            "/api/teams/", {"name": "Team A", "is_active": False}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(response.data["is_active"])


class TeamDetailApiTests(APITestCase):
    def setUp(self):
        self.team = Team.objects.create(name="Team A", description="Backend")

    def url(self, pk=None):
        return f"/api/teams/{pk or self.team.pk}/"

    def test_get_team(self):
        response = self.client.get(self.url())
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["name"], "Team A")
        self.assertEqual(response.data["description"], "Backend")

    def test_get_deleted_team(self):
        self.team.is_active = False
        self.team.save()
        response = self.client.get(self.url())
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertFalse(response.data["is_active"])

    def test_unknown_team_is_404(self):
        response = self.client.get(self.url(9999))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_rename_team(self):
        response = self.client.patch(self.url(), {"name": "Team Alpha"}, format="json")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.team.refresh_from_db()
        self.assertEqual(self.team.name, "Team Alpha")
        self.assertEqual(self.team.description, "Backend")  # unchanged

    def test_edit_description(self):
        response = self.client.patch(
            self.url(), {"description": "QA"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.team.refresh_from_db()
        self.assertEqual(self.team.description, "QA")

    def test_keeping_the_same_name_is_allowed(self):
        response = self.client.patch(self.url(), {"name": "team a"}, format="json")
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_rename_to_existing_name_is_rejected(self):
        Team.objects.create(name="Team B")
        response = self.client.patch(self.url(), {"name": "Team B"}, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("name", response.data)

    def test_put_is_not_allowed(self):
        response = self.client.put(self.url(), {"name": "X"}, format="json")
        self.assertEqual(response.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)


class TeamDeleteApiTests(APITestCase):
    def setUp(self):
        self.team = Team.objects.create(name="Team A")
        self.user = User.objects.create_user(username="ana")
        (
            self.past_sprint,
            self.current_sprint,
            self.future_sprint,
        ) = create_lifecycle_sprints()
        for sprint in (self.past_sprint, self.current_sprint, self.future_sprint):
            TeamSprint.objects.create(sprint=sprint, team=self.team)
            TeamMembership.objects.create(sprint=sprint, team=self.team, user=self.user)

    def test_delete_deactivates_the_team(self):
        response = self.client.delete(f"/api/teams/{self.team.pk}/")
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.team.refresh_from_db()
        self.assertFalse(self.team.is_active)  # still in the database

    def test_delete_keeps_past_sprints_and_frees_members_from_now_on(self):
        self.client.delete(f"/api/teams/{self.team.pk}/")
        sprints = list(self.team.team_memberships.values_list("sprint__name", flat=True))
        self.assertEqual(sprints, ["Past"])

    def test_delete_does_not_touch_other_teams(self):
        other = Team.objects.create(name="Team B")
        bob = User.objects.create_user(username="bob")
        TeamMembership.objects.create(sprint=self.current_sprint, team=other, user=bob)
        self.client.delete(f"/api/teams/{self.team.pk}/")
        self.assertTrue(
            TeamMembership.objects.filter(team=other, sprint=self.current_sprint).exists()
        )

    def new_team(self):
        """A team only in the current and future sprints."""
        team = Team.objects.create(name="Team New")
        for sprint in (self.current_sprint, self.future_sprint):
            TeamSprint.objects.create(sprint=sprint, team=team)
        return team

    def test_team_never_in_an_ended_sprint_is_deleted_completely(self):
        team = self.new_team()
        response = self.client.delete(f"/api/teams/{team.pk}/")
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(Team.objects.filter(pk=team.pk).exists())

    def test_team_in_an_ended_sprint_is_only_deactivated(self):
        team = self.new_team()
        TeamSprint.objects.create(sprint=self.past_sprint, team=team)
        self.client.delete(f"/api/teams/{team.pk}/")
        team.refresh_from_db()
        self.assertFalse(team.is_active)

    def test_team_with_a_member_in_an_ended_sprint_is_only_deactivated(self):
        # No TeamSprint row in the past sprint, only a membership.
        team = self.new_team()
        bob = User.objects.create_user(username="bob")
        TeamMembership.objects.create(sprint=self.past_sprint, team=team, user=bob)
        self.client.delete(f"/api/teams/{team.pk}/")
        team.refresh_from_db()
        self.assertFalse(team.is_active)
        self.assertTrue(team.team_memberships.filter(sprint=self.past_sprint).exists())

    def test_team_with_a_done_ticket_is_only_deactivated(self):
        team = self.new_team()
        ticket = Ticket.objects.create(
            type=Ticket.Type.STORY, title="A ticket", priority=1,
            created_by=self.user, status=Ticket.Status.DONE,
        )
        ticket.teams.add(team)
        self.client.delete(f"/api/teams/{team.pk}/")
        team.refresh_from_db()
        self.assertFalse(team.is_active)

    def test_delete_unknown_team_is_404(self):
        response = self.client.delete("/api/teams/9999/")
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

