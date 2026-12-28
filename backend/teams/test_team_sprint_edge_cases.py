from datetime import timedelta

from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase

from sprints.models import Sprint
from tickets.models import Ticket

from .models import Team, TeamMembership, TeamSprint, TeamSprintCapacity
from .test_sprint_fixtures import create_lifecycle_sprints

User = get_user_model()


class TeamSprintEdgeCaseBase(APITestCase):
    """A past, a current and three future sprints, changed through the API."""

    def setUp(self):
        self.past, self.current, self.future = create_lifecycle_sprints()
        self.later = self.sprint_after(self.future, "Later")
        self.last = self.sprint_after(self.later, "Last")
        self.ana = User.objects.create_user(username="ana")

    def sprint_after(self, sprint, name):
        return Sprint.objects.create(
            name=name,
            start_date=sprint.end_date + timedelta(days=1),
            end_date=sprint.end_date + timedelta(days=14),
        )

    def new_sprint(self, name="New"):
        """Creates the sprint after all the others through the API."""
        start = Sprint.objects.order_by("-end_date").first().end_date + timedelta(days=1)
        response = self.client.post("/api/sprints/", {
            "name": name,
            "start_date": start.isoformat(),
            "end_date": (start + timedelta(days=13)).isoformat(),
        }, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        return Sprint.objects.get(pk=response.data["id"])

    def create_team(self, name, sprint=None, **body):
        if sprint is not None:
            body["sprint"] = sprint.pk
        response = self.client.post("/api/teams/", {"name": name, **body}, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        return Team.objects.get(pk=response.data["id"])

    def team_in(self, *sprints, name="Team A", **fields):
        """A team that is part of these sprints, without members."""
        team = Team.objects.create(name=name, **fields)
        for sprint in sprints:
            TeamSprint.objects.create(team=team, sprint=sprint)
        return team

    def join(self, team, *sprints, user=None, **fields):
        for sprint in sprints:
            TeamMembership.objects.create(
                user=user or self.ana, team=team, sprint=sprint, **fields
            )

    def delete_team(self, team, query=""):
        response = self.client.delete(f"/api/teams/{team.pk}/{query}")
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)

    def add_to_sprint(self, team, sprint):
        response = self.client.post(
            f"/api/teams/{team.pk}/sprints/", {"sprint": sprint.pk}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        return response

    def add_member(self, team, sprint, apply_to="following", **body):
        response = self.client.post("/api/memberships/", {
            "user": self.ana.pk, "team": team.pk, "sprint": sprint.pk,
            "apply_to": apply_to, **body,
        }, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

    def patch_member(self, sprint, apply_to="following", **body):
        membership = TeamMembership.objects.get(user=self.ana, sprint=sprint)
        response = self.client.patch(
            f"/api/memberships/{membership.pk}/", {"apply_to": apply_to, **body},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def teams(self, sprint):
        return sorted(
            TeamSprint.objects.filter(sprint=sprint).values_list("team__name", flat=True)
        )

    def team_of(self, sprint, user=None):
        """The user's team in the sprint, or None."""
        membership = TeamMembership.objects.filter(
            user=user or self.ana, sprint=sprint
        ).first()
        return membership and membership.team

    def assertDefaultTeam(self, team):
        self.ana.refresh_from_db()
        self.assertEqual(self.ana.default_team, team)

    def assertInNewSprints(self, team, expected):
        team.refresh_from_db()
        self.assertEqual(team.in_new_sprints, expected)


class TeamInNewSprintsTests(TeamSprintEdgeCaseBase):
    """Team.in_new_sprints: which teams a new sprint starts with."""

    # Creating a team

    def test_team_created_for_one_sprint_is_only_in_that_sprint(self):
        for body in ({}, {"apply_to": "sprint"}):
            with self.subTest(body=body):
                team = self.create_team(f"Team {len(body)}", self.current, **body)
                self.assertInNewSprints(team, False)
                self.assertEqual(
                    list(team.team_sprints.values_list("sprint", flat=True)),
                    [self.current.pk],
                )
        self.assertEqual(self.teams(self.new_sprint()), [])

    def test_team_created_for_the_last_sprint_only_is_not_in_a_new_sprint(self):
        self.create_team("Team A", self.last, apply_to="sprint")
        self.assertEqual(self.teams(self.last), ["Team A"])
        self.assertEqual(self.teams(self.new_sprint()), [])

    def test_team_created_for_following_sprints_is_in_later_and_new_sprints(self):
        team = self.create_team("Team A", self.future, apply_to="following")
        self.assertInNewSprints(team, True)
        for sprint in (self.past, self.current):
            self.assertEqual(self.teams(sprint), [])
        for sprint in (self.future, self.later, self.last):
            self.assertEqual(self.teams(sprint), ["Team A"])
        for name in ("New 1", "New 2", "New 3"):
            self.assertEqual(self.teams(self.new_sprint(name)), ["Team A"])

    def test_only_the_following_team_goes_into_a_new_sprint(self):
        self.create_team("Following", self.last, apply_to="following")
        self.create_team("One sprint", self.last, apply_to="sprint")
        self.assertEqual(self.teams(self.last), ["Following", "One sprint"])
        self.assertEqual(self.teams(self.new_sprint()), ["Following"])

    def test_team_created_without_a_sprint_is_not_in_new_sprints(self):
        self.assertInNewSprints(self.create_team("Team A"), False)
        self.assertInNewSprints(self.create_team("Team B", apply_to="following"), False)
        self.assertEqual(self.teams(self.new_sprint()), [])

    def test_editing_a_team_does_not_change_it(self):
        team = self.create_team("Team A", self.current, apply_to="following")
        self.client.patch(f"/api/teams/{team.pk}/", {"name": "Team B"}, format="json")
        self.assertInNewSprints(team, True)

    # Teams that already exist

    def test_existing_teams_go_into_new_sprints(self):
        # Not in the sprint right before the new one, but still in new ones.
        team = self.team_in(self.current)
        self.assertInNewSprints(team, True)
        self.assertEqual(self.teams(self.new_sprint()), ["Team A"])

    def test_inactive_team_is_never_in_a_new_sprint(self):
        self.team_in(self.last, is_active=False, in_new_sprints=True)
        self.assertEqual(self.teams(self.new_sprint()), [])

    # Deleting a team

    def test_deleted_with_following_is_not_in_new_sprints(self):
        # Still in the current sprint, so the team stays active.
        team = self.team_in(self.current, self.future, self.last)
        self.delete_team(team, f"?sprint={self.future.pk}&apply_to=following")
        self.assertInNewSprints(team, False)
        self.assertTrue(team.is_active)
        self.assertEqual(self.teams(self.new_sprint()), [])

    def test_deleted_without_sprint_is_not_in_new_sprints(self):
        team = self.team_in(self.past, self.current, self.last)
        self.delete_team(team)
        self.assertInNewSprints(team, False)
        self.assertEqual(self.teams(self.new_sprint()), [])

    def test_deleted_only_from_the_last_sprint_comes_back_in_new_sprints(self):
        team = self.team_in(self.current, self.last)
        self.ana.default_team = team
        self.ana.save()
        self.join(team, self.current, self.last)
        self.delete_team(team, f"?sprint={self.last.pk}")
        self.assertInNewSprints(team, True)
        self.assertEqual(self.teams(self.last), [])

        new = self.new_sprint()
        self.assertEqual(self.teams(new), ["Team A"])
        self.assertEqual(self.team_of(new), team)

    # + Add Team

    def test_add_team_changes_only_that_sprint(self):
        for in_new_sprints in (True, False):
            with self.subTest(in_new_sprints=in_new_sprints):
                team = self.team_in(
                    self.past, name=f"Team {in_new_sprints}", in_new_sprints=in_new_sprints
                )
                user = User.objects.create_user(username=f"dev-{in_new_sprints}")
                self.join(team, self.past, user=user)

                response = self.add_to_sprint(team, self.future)

                self.assertEqual(response.data["members_added"], 1)
                self.assertEqual(
                    set(team.team_sprints.values_list("sprint", flat=True)),
                    {self.past.pk, self.future.pk},
                )
                self.assertEqual(self.team_of(self.future, user), team)
                self.assertIsNone(self.team_of(self.later, user))
                self.assertInNewSprints(team, in_new_sprints)
                user.refresh_from_db()
                self.assertIsNone(user.default_team)

    def test_team_added_to_the_last_sprint_is_not_in_a_new_sprint(self):
        team = self.team_in(self.past, in_new_sprints=False)
        self.join(team, self.past)
        self.add_to_sprint(team, self.last)
        self.assertEqual(self.team_of(self.last), team)

        new = self.new_sprint()
        self.assertEqual(self.teams(new), [])
        self.assertIsNone(self.team_of(new))

    def test_team_deleted_with_following_and_added_back_is_not_in_new_sprints(self):
        team = self.team_in(self.past, self.current)
        self.delete_team(team, f"?sprint={self.current.pk}&apply_to=following")
        self.add_to_sprint(team, self.last)
        self.assertInNewSprints(team, False)
        self.assertTrue(team.is_active)
        self.assertEqual(self.teams(self.new_sprint()), [])

    def test_team_deactivated_with_only_this_sprint_and_added_back(self):
        team = self.team_in(self.future)
        # Its ticket keeps it, so it's deactivated and not deleted for good.
        ticket = Ticket.objects.create(
            type=Ticket.Type.STORY, title="A ticket", priority=1, created_by=self.ana
        )
        ticket.teams.add(team)

        self.delete_team(team, f"?sprint={self.future.pk}&apply_to=sprint")
        self.assertInNewSprints(team, False)
        self.assertFalse(team.is_active)

        self.add_to_sprint(team, self.last)
        self.assertInNewSprints(team, False)
        self.assertTrue(team.is_active)
        self.assertEqual(self.teams(self.last), ["Team A"])
        self.assertEqual(self.teams(self.new_sprint()), [])

    # Members in new sprints

    def test_members_added_for_one_sprint_are_not_in_a_new_sprint(self):
        following = self.create_team("Following", self.last, apply_to="following")
        self.add_member(following, self.last, apply_to="sprint")
        self.assertDefaultTeam(None)
        self.assertIsNone(self.team_of(self.new_sprint()))

    def test_new_sprint_puts_developers_in_their_default_team_only(self):
        # In the last sprint ana is in a team that doesn't go on.
        default = self.team_in(self.current, name="Default")
        one_sprint = self.create_team("One sprint", self.last, apply_to="sprint")
        self.ana.default_team = default
        self.ana.save()
        self.join(one_sprint, self.last)
        new = self.new_sprint()
        self.assertEqual(self.teams(new), ["Default"])
        self.assertEqual(self.team_of(new), default)

    def test_default_team_that_is_not_in_new_sprints_is_ignored(self):
        team = self.team_in(
            self.last, in_new_sprints=False, default_refined_points=15
        )
        self.ana.default_team = team
        self.ana.save()
        new = self.new_sprint()
        self.assertIsNone(self.team_of(new))
        self.assertFalse(TeamSprintCapacity.objects.filter(sprint=new).exists())


class MembershipFollowingTests(TeamSprintEdgeCaseBase):
    """apply_to=following changes only the later sprints the team is part of."""

    def setUp(self):
        super().setUp()
        self.team_c = self.team_in(
            self.past, self.current, self.future, self.later, self.last, name="Team C"
        )
        self.ana.default_team = self.team_c
        self.ana.save()

    def test_moving_to_a_team_only_in_this_sprint(self):
        """Lucia's case: Team D doesn't exist in the next sprint."""
        team_d = self.create_team("Team D", self.current, apply_to="sprint")
        self.join(self.team_c, self.current, self.future)

        self.patch_member(self.current, team=team_d.pk)

        self.assertEqual(self.team_of(self.current), team_d)
        self.assertEqual(self.team_of(self.future), self.team_c)
        self.assertEqual(self.teams(self.future), ["Team C"])
        self.assertDefaultTeam(self.team_c)
        self.assertEqual(self.team_of(self.new_sprint()), self.team_c)

    def test_adding_to_a_team_only_in_this_sprint(self):
        """Lucia's case with POST: ana is in no team in this sprint yet."""
        team_d = self.create_team("Team D", self.current, apply_to="sprint")
        self.join(self.team_c, self.future)

        self.add_member(team_d, self.current)

        self.assertEqual(self.team_of(self.current), team_d)
        self.assertEqual(self.team_of(self.future), self.team_c)
        self.assertEqual(self.teams(self.future), ["Team C"])
        self.assertDefaultTeam(self.team_c)
        self.assertEqual(self.team_of(self.new_sprint()), self.team_c)

    def test_move_skips_the_sprints_without_the_new_team(self):
        team_d = self.team_in(self.current, self.later, name="Team D")
        self.join(self.team_c, self.current, self.future, self.later, self.last)

        self.patch_member(self.current, team=team_d.pk)

        self.assertEqual(self.team_of(self.current), team_d)
        self.assertEqual(self.team_of(self.future), self.team_c)
        self.assertEqual(self.team_of(self.later), team_d)
        self.assertEqual(self.team_of(self.last), self.team_c)
        self.assertEqual(self.teams(self.future), ["Team C"])
        self.assertEqual(self.teams(self.last), ["Team C"])

    def test_add_skips_the_sprints_without_the_team(self):
        # Later: moved from Team C. Last: no team yet, so added.
        team_d = self.team_in(self.current, self.later, self.last, name="Team D")
        self.join(self.team_c, self.future, self.later)

        self.add_member(team_d, self.current)

        self.assertEqual(self.team_of(self.future), self.team_c)
        self.assertEqual(self.team_of(self.later), team_d)
        self.assertEqual(self.team_of(self.last), team_d)
        self.assertEqual(self.teams(self.future), ["Team C"])

    def test_add_leaves_them_in_no_team_where_the_team_does_not_exist(self):
        team_d = self.create_team("Team D", self.current, apply_to="sprint")
        self.add_member(team_d, self.current)
        for sprint in (self.future, self.later, self.last):
            self.assertIsNone(self.team_of(sprint))
            self.assertEqual(self.teams(sprint), ["Team C"])

    def test_refined_capacity_goes_only_where_the_last_member_leaves(self):
        for change in ("add", "move"):
            with self.subTest(change=change):
                TeamMembership.objects.all().delete()
                TeamSprintCapacity.objects.all().delete()
                team_d = self.team_in(self.current, self.later, name=f"Team {change}")
                self.join(self.team_c, self.future, self.later)
                for sprint in (self.future, self.later):
                    TeamSprintCapacity.objects.create(
                        team=self.team_c, sprint=sprint, refined_points=5
                    )
                if change == "add":
                    self.add_member(team_d, self.current)
                else:
                    self.join(self.team_c, self.current)
                    self.patch_member(self.current, team=team_d.pk)
                self.assertEqual(
                    list(self.team_c.sprint_capacities.values_list("sprint", flat=True)),
                    [self.future.pk],
                )

    def test_default_team_follows_a_team_in_new_sprints(self):
        for change in ("add", "move"):
            with self.subTest(change=change):
                TeamMembership.objects.all().delete()
                team_d = self.create_team(
                    f"Team {change}", self.current, apply_to="following"
                )
                if change == "add":
                    self.add_member(team_d, self.current)
                else:
                    self.join(self.team_c, self.current)
                    self.patch_member(self.current, team=team_d.pk)
                self.assertDefaultTeam(team_d)
                self.assertEqual(self.team_of(self.new_sprint(f"New {change}")), team_d)

    def test_only_this_sprint_changes_nothing_else(self):
        team_d = self.create_team("Team D", self.current, apply_to="following")
        self.join(self.team_c, self.current, self.future)
        self.patch_member(self.current, apply_to="sprint", team=team_d.pk)
        self.assertEqual(self.team_of(self.current), team_d)
        self.assertEqual(self.team_of(self.future), self.team_c)
        self.assertDefaultTeam(self.team_c)

    def test_past_and_earlier_sprints_never_change(self):
        team_d = self.team_in(
            self.past, self.current, self.future, self.later, name="Team D"
        )
        self.join(self.team_c, self.past, self.current, self.future)
        self.patch_member(self.future, team=team_d.pk)
        self.assertEqual(self.team_of(self.past), self.team_c)
        self.assertEqual(self.team_of(self.current), self.team_c)
        self.assertEqual(self.team_of(self.future), team_d)

        TeamMembership.objects.filter(sprint=self.future).delete()
        self.add_member(team_d, self.future)
        self.assertEqual(self.team_of(self.past), self.team_c)
        self.assertEqual(self.team_of(self.current), self.team_c)

    def test_role_change_with_following(self):
        self.join(self.team_c, self.current, self.future, self.last)
        self.patch_member(self.current, role="SCRUM_MASTER")
        for sprint in (self.current, self.future, self.last):
            membership = TeamMembership.objects.get(user=self.ana, sprint=sprint)
            self.assertEqual(membership.role, "SCRUM_MASTER")
            self.assertEqual(membership.team, self.team_c)
        self.assertIsNone(self.team_of(self.later))
        self.assertDefaultTeam(self.team_c)

    def test_remove_with_following(self):
        team_d = self.team_in(self.later, name="Team D")
        self.join(self.team_c, self.past, self.current, self.future)
        self.join(team_d, self.later)
        membership = TeamMembership.objects.get(user=self.ana, sprint=self.current)
        response = self.client.delete(
            f"/api/memberships/{membership.pk}/?apply_to=following"
        )
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertEqual(self.team_of(self.past), self.team_c)
        self.assertIsNone(self.team_of(self.current))
        self.assertIsNone(self.team_of(self.future))
        self.assertEqual(self.team_of(self.later), team_d)
        self.assertDefaultTeam(None)
        self.assertIsNone(self.team_of(self.new_sprint()))
