from datetime import timedelta

from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase

from sprints.models import Sprint

from .models import Team, TeamMembership, TeamSprint, TeamSprintCapacity
from .test_sprint_fixtures import create_lifecycle_sprints

User = get_user_model()


class AddTeamToSprintApiTests(APITestCase):
    """POST /teams/<id>/sprints/ adds an existing team to a sprint (S5-U5b)."""

    def setUp(self):
        self.past, self.current, self.future = create_lifecycle_sprints()
        self.later = self.sprint_after(self.future, "Later")
        self.team = Team.objects.create(name="Team A")

    def sprint_after(self, sprint, name):
        return Sprint.objects.create(
            name=name,
            start_date=sprint.end_date + timedelta(days=1),
            end_date=sprint.end_date + timedelta(days=14),
        )

    def team_in(self, sprint, *users):
        """Makes the team part of the sprint, with these users as members."""
        TeamSprint.objects.create(team=self.team, sprint=sprint)
        for user in users:
            TeamMembership.objects.create(user=user, team=self.team, sprint=sprint)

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
        ana = User.objects.create_user(username="ana")
        self.team_in(self.past, ana)

        response = self.add(self.current, with_members=False)

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["team"]["id"], self.team.pk)
        self.assertEqual(response.data["members_added"], 0)
        self.assertEqual(self.members(self.current), [])

    def test_team_is_only_added_to_the_selected_sprint(self):
        response = self.add(self.current)

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(
            list(TeamSprint.objects.filter(team=self.team).values_list("sprint", flat=True)),
            [self.current.pk],
        )

    def test_members_come_from_the_last_earlier_sprint_of_the_team(self):
        # The team is in sprints 1, 2 and 4, and is added to sprint 3.
        sprint_1, sprint_2, sprint_3 = self.current, self.future, self.later
        sprint_4 = self.sprint_after(sprint_3, "Latest")
        ana = User.objects.create_user(username="ana")
        ben = User.objects.create_user(username="ben")
        cara = User.objects.create_user(username="cara")
        dan = User.objects.create_user(username="dan")
        self.team_in(sprint_1, ana)
        self.team_in(sprint_2, ben, cara)
        self.team_in(sprint_4, dan)

        response = self.add(sprint_3)

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["members_added"], 2)
        self.assertEqual(self.members(sprint_3), ["ben", "cara"])
        # Everyone joins as a Developer, and only in sprint 3.
        self.assertEqual(
            set(TeamMembership.objects.filter(sprint=sprint_3).values_list("role", flat=True)),
            {"DEVELOPER"},
        )
        self.assertEqual(self.members(sprint_4), ["dan"])

    def test_only_active_developers_are_added(self):
        ana = User.objects.create_user(username="ana")
        ben = User.objects.create_user(username="ben", is_active=False)
        po = User.objects.create_user(username="paula", role=User.Role.PRODUCT_OWNER)
        TeamMembership.objects.create(
            user=ana, team=self.team, sprint=self.past,
            role=TeamMembership.Role.SCRUM_MASTER,
        )
        self.team_in(self.past, ben, po)

        response = self.add(self.current)

        self.assertEqual(response.data["members_added"], 1)
        self.assertEqual(self.members(self.current), ["ana"])
        self.assertEqual(
            TeamMembership.objects.get(user=ana, sprint=self.current).role,
            "DEVELOPER",
        )

    def test_team_without_an_earlier_sprint_gets_no_members(self):
        # A membership in a sprint the team is not part of doesn't count.
        ana = User.objects.create_user(username="ana", default_team=self.team)
        TeamMembership.objects.create(user=ana, team=self.team, sprint=self.past)

        response = self.add(self.current)

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["members_added"], 0)
        self.assertEqual(self.members(self.current), [])

    def test_user_already_in_another_team_is_skipped(self):
        other = Team.objects.create(name="Team B")
        ana = User.objects.create_user(username="ana")
        ben = User.objects.create_user(username="ben")
        self.team_in(self.past, ana, ben)
        TeamMembership.objects.create(user=ben, team=other, sprint=self.current)

        response = self.add(self.current)

        self.assertEqual(response.data["members_added"], 1)
        self.assertEqual(self.members(self.current), ["ana"])
        self.assertEqual(self.members(self.current, team=other), ["ben"])

    def test_default_team_is_set_only_when_it_was_empty(self):
        other = Team.objects.create(name="Team B")
        ana = User.objects.create_user(username="ana")
        ben = User.objects.create_user(username="ben", default_team=other)
        cara = User.objects.create_user(username="cara")
        self.team_in(self.past, ana, ben, cara)
        # cara is skipped, so her empty default team stays empty.
        TeamMembership.objects.create(user=cara, team=other, sprint=self.current)

        self.add(self.current)

        for user in (ana, ben, cara):
            user.refresh_from_db()
        self.assertEqual(ana.default_team, self.team)
        self.assertEqual(ben.default_team, other)
        self.assertIsNone(cara.default_team)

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

    def test_team_added_back_does_not_bring_back_its_refined_capacity(self):
        # In the past sprint too, so deleting it only deactivates it.
        ana = User.objects.create_user(username="ana", default_team=self.team)
        for sprint in (self.past, self.current, self.future, self.later):
            self.team_in(sprint, ana)
        self.team.default_refined_points = 15
        self.team.save()

        response = self.client.delete(
            f"/api/teams/{self.team.pk}/?sprint={self.current.pk}&apply_to=following"
        )
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.team.refresh_from_db()
        self.assertIsNone(self.team.default_refined_points)

        # Added back to the last sprint, so a new sprint takes it over.
        response = self.add(self.later)
        self.assertEqual(response.data["members_added"], 1)

        start = self.later.end_date + timedelta(days=1)
        response = self.client.post("/api/sprints/", {
            "name": "Next",
            "start_date": start.isoformat(),
            "end_date": (start + timedelta(days=13)).isoformat(),
        }, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        next_sprint = Sprint.objects.get(pk=response.data["id"])

        self.assertEqual(self.members(next_sprint), ["ana"])
        self.assertFalse(
            TeamSprintCapacity.objects.filter(team=self.team, sprint=next_sprint).exists()
        )
