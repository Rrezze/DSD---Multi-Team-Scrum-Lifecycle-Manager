from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase

from .models import Team, TeamMembership, TeamSprint, TeamSprintCapacity
from .test_sprint_fixtures import create_lifecycle_sprints

User = get_user_model()


class RefinedCapacityApiTests(APITestCase):
    """Refined team capacity (S4-18). Team A (ana) and Team B (luka) in the
    current and the future sprint, nobody absent, so each team's calculated
    capacity is 10 points per week of the sprint."""

    def setUp(self):
        self.past, self.current, self.future = create_lifecycle_sprints()
        self.team_a = Team.objects.create(name="Team A")
        self.team_b = Team.objects.create(name="Team B")
        ana = User.objects.create_user(username="ana")
        luka = User.objects.create_user(username="luka")
        for sprint in (self.past, self.current, self.future):
            TeamMembership.objects.create(user=ana, team=self.team_a, sprint=sprint)
            TeamMembership.objects.create(user=luka, team=self.team_b, sprint=sprint)

    def refine(self, team, sprint, points, apply_to=None):
        body = {"sprint": sprint.pk, "refined_points": points}
        if apply_to is not None:
            body["apply_to"] = apply_to
        return self.client.put(
            f"/api/teams/{team.pk}/capacity/", body, format="json"
        )

    def capacity(self, team, sprint=None):
        sprint = sprint or self.current
        response = self.client.get(f"/api/teams/capacity/?sprint={sprint.pk}")
        return next(t for t in response.data if t["team"] == team.pk)

    def test_without_refined_capacity_the_calculated_one_is_used(self):
        team_a = self.capacity(self.team_a)
        self.assertIsNone(team_a["refined_capacity_points"])
        self.assertEqual(team_a["capacity_points"], team_a["calculated_capacity_points"])

    def test_refined_capacity_replaces_the_calculated_one(self):
        calculated = self.capacity(self.team_a)["calculated_capacity_points"]
        response = self.refine(self.team_a, self.current, 7)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data, {
            "sprint": self.current.pk, "refined_points": 7, "apply_to": "sprint",
        })

        team_a = self.capacity(self.team_a)
        self.assertEqual(team_a["capacity_points"], 7)
        self.assertEqual(team_a["refined_capacity_points"], 7)
        self.assertEqual(team_a["calculated_capacity_points"], calculated)

    def test_refined_capacity_can_be_changed(self):
        self.refine(self.team_a, self.current, 7)
        self.refine(self.team_a, self.current, 12)
        self.assertEqual(self.capacity(self.team_a)["capacity_points"], 12)
        self.assertEqual(TeamSprintCapacity.objects.count(), 1)

    def test_null_goes_back_to_the_calculated_capacity(self):
        self.refine(self.team_a, self.current, 7)
        response = self.refine(self.team_a, self.current, None)
        self.assertEqual(response.status_code, status.HTTP_200_OK)

        team_a = self.capacity(self.team_a)
        self.assertIsNone(team_a["refined_capacity_points"])
        self.assertEqual(team_a["capacity_points"], team_a["calculated_capacity_points"])
        self.assertFalse(TeamSprintCapacity.objects.exists())

    def test_null_without_refined_capacity_does_nothing(self):
        response = self.refine(self.team_a, self.current, None)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertFalse(TeamSprintCapacity.objects.exists())

    def test_zero_is_allowed(self):
        self.refine(self.team_a, self.current, 0)
        self.assertEqual(self.capacity(self.team_a)["capacity_points"], 0)

    def test_negative_points_are_rejected(self):
        response = self.refine(self.team_a, self.current, -1)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("refined_points", response.data)

    def test_refined_points_are_required(self):
        response = self.client.put(
            f"/api/teams/{self.team_a.pk}/capacity/",
            {"sprint": self.current.pk},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("refined_points", response.data)

    def test_unknown_sprint_is_rejected(self):
        response = self.client.put(
            f"/api/teams/{self.team_a.pk}/capacity/",
            {"sprint": 9999, "refined_points": 7},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("sprint", response.data)

    def test_unknown_team_is_404(self):
        response = self.client.put(
            "/api/teams/9999/capacity/",
            {"sprint": self.current.pk, "refined_points": 7},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_ended_sprint_cant_be_refined(self):
        response = self.refine(self.team_a, self.past, 7)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("sprint", response.data)
        self.assertFalse(TeamSprintCapacity.objects.exists())

    def test_future_sprint_can_be_refined(self):
        response = self.refine(self.team_a, self.future, 7)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(self.capacity(self.team_a, self.future)["capacity_points"], 7)

    def test_other_teams_keep_their_capacity(self):
        self.refine(self.team_a, self.current, 7)
        team_b = self.capacity(self.team_b)
        self.assertIsNone(team_b["refined_capacity_points"])
        self.assertEqual(team_b["capacity_points"], team_b["calculated_capacity_points"])

    def test_other_sprints_keep_their_capacity(self):
        self.refine(self.team_a, self.current, 7)
        team_a = self.capacity(self.team_a, self.future)
        self.assertIsNone(team_a["refined_capacity_points"])
        self.assertEqual(team_a["capacity_points"], team_a["calculated_capacity_points"])

    def test_deleted_team_cant_be_refined(self):
        self.team_a.is_active = False
        self.team_a.save()
        response = self.refine(self.team_a, self.current, 7)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("team", response.data)

    def test_team_without_members_in_the_sprint_cant_be_refined(self):
        team_c = Team.objects.create(name="Team C")
        response = self.refine(team_c, self.current, 7)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("team", response.data)
        self.assertFalse(TeamSprintCapacity.objects.exists())

    def test_only_this_sprint_by_default(self):
        self.refine(self.team_a, self.current, 7)
        self.assertIsNone(
            self.capacity(self.team_a, self.future)["refined_capacity_points"]
        )

    def test_following_also_refines_later_sprints(self):
        response = self.refine(self.team_a, self.current, 7, apply_to="following")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(self.capacity(self.team_a)["capacity_points"], 7)
        self.assertEqual(self.capacity(self.team_a, self.future)["capacity_points"], 7)

    def test_following_overwrites_a_later_refined_capacity(self):
        self.refine(self.team_a, self.future, 3)
        self.refine(self.team_a, self.current, 7, apply_to="following")
        self.assertEqual(self.capacity(self.team_a, self.future)["capacity_points"], 7)

    def test_following_doesnt_change_earlier_sprints(self):
        TeamSprintCapacity.objects.create(
            team=self.team_a, sprint=self.past, refined_points=5
        )
        self.refine(self.team_a, self.current, 7, apply_to="following")
        self.assertEqual(
            TeamSprintCapacity.objects.get(team=self.team_a, sprint=self.past).refined_points,
            5,
        )

    def test_following_doesnt_change_other_teams(self):
        self.refine(self.team_a, self.current, 7, apply_to="following")
        self.assertIsNone(
            self.capacity(self.team_b, self.future)["refined_capacity_points"]
        )

    def test_following_skips_sprints_where_the_team_has_no_members(self):
        TeamMembership.objects.filter(team=self.team_a, sprint=self.future).delete()
        self.refine(self.team_a, self.current, 7, apply_to="following")
        self.assertFalse(
            TeamSprintCapacity.objects.filter(team=self.team_a, sprint=self.future).exists()
        )

    def test_null_with_following_resets_later_sprints_too(self):
        self.refine(self.team_a, self.current, 7, apply_to="following")
        self.refine(self.team_a, self.current, None, apply_to="following")
        self.assertFalse(TeamSprintCapacity.objects.filter(team=self.team_a).exists())

    def test_null_for_this_sprint_keeps_later_sprints(self):
        self.refine(self.team_a, self.current, 7, apply_to="following")
        self.refine(self.team_a, self.current, None)
        self.assertEqual(self.capacity(self.team_a, self.future)["capacity_points"], 7)

    def test_unknown_apply_to_is_rejected(self):
        response = self.refine(self.team_a, self.current, 7, apply_to="all")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("apply_to", response.data)

    def test_removing_the_last_member_removes_the_refined_capacity(self):
        self.refine(self.team_a, self.current, 22)
        membership = TeamMembership.objects.get(team=self.team_a, sprint=self.current)

        response = self.client.delete(f"/api/memberships/{membership.pk}/")
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(
            TeamSprintCapacity.objects.filter(team=self.team_a, sprint=self.current).exists()
        )

        # A new member starts from the calculated capacity.
        TeamMembership.objects.create(
            user=User.objects.create_user(username="maria"),
            team=self.team_a, sprint=self.current,
        )
        team_a = self.capacity(self.team_a)
        self.assertIsNone(team_a["refined_capacity_points"])
        self.assertEqual(team_a["capacity_points"], team_a["calculated_capacity_points"])

    def test_removing_a_member_keeps_the_refined_capacity_when_members_are_left(self):
        TeamMembership.objects.create(
            user=User.objects.create_user(username="maria"),
            team=self.team_a, sprint=self.current,
        )
        self.refine(self.team_a, self.current, 22)
        membership = TeamMembership.objects.get(
            team=self.team_a, sprint=self.current, user__username="ana"
        )

        self.client.delete(f"/api/memberships/{membership.pk}/")
        self.assertEqual(self.capacity(self.team_a)["refined_capacity_points"], 22)

    def test_deleting_the_last_member_removes_the_refined_capacity(self):
        self.refine(self.team_a, self.current, 22)
        ana = User.objects.get(username="ana")

        response = self.client.delete(f"/api/users/{ana.pk}/")
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)

        self.assertFalse(
            TeamSprintCapacity.objects.filter(team=self.team_a, sprint=self.current).exists()
        )
        # Team B still has its member, so nothing changes there.
        self.refine(self.team_b, self.current, 5)
        self.assertEqual(self.capacity(self.team_b)["refined_capacity_points"], 5)

    def test_moving_the_last_member_in_later_sprints_removes_their_refined_capacity(self):
        # luka is Team B's only member. Adding him to Team A from the current
        # sprint on moves him out of Team B in the future sprint.
        TeamSprint.objects.create(team=self.team_a, sprint=self.future)
        self.refine(self.team_b, self.future, 9)
        luka = User.objects.get(username="luka")
        TeamMembership.objects.filter(user=luka, sprint=self.current).delete()

        response = self.client.post("/api/memberships/", {
            "user": luka.pk,
            "team": self.team_a.pk,
            "sprint": self.current.pk,
            "apply_to": "following",
        }, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

        self.assertFalse(
            TeamSprintCapacity.objects.filter(team=self.team_b, sprint=self.future).exists()
        )