from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase

from .models import Team, TeamMembership, TeamSprint
from .test_sprint_fixtures import create_lifecycle_sprints

User = get_user_model()


class MembershipApiTestBase(APITestCase):
    """Two teams, a Developer and a past, a current and a future sprint."""

    def setUp(self):
        self.team_a = Team.objects.create(name="Team A")
        self.team_b = Team.objects.create(name="Team B")
        self.dev = User.objects.create_user(username="ana")  # role DEVELOPER by default
        (
            self.past_sprint,
            self.current_sprint,
            self.future_sprint,
        ) = create_lifecycle_sprints()

    def create(self, **data):
        body = {"user": self.dev.pk, "team": self.team_a.pk, "sprint": self.current_sprint.pk}
        body.update(data)
        return self.client.post("/api/memberships/", body, format="json")


class MembershipCreateApiTests(MembershipApiTestBase):
    def test_add_developer_to_team(self):
        response = self.create()
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        membership = TeamMembership.objects.get(pk=response.data["id"])
        self.assertEqual(membership.user, self.dev)
        self.assertEqual(membership.team, self.team_a)
        self.assertEqual(membership.sprint, self.current_sprint)
        self.assertEqual(membership.role, TeamMembership.Role.DEVELOPER)

    def test_add_as_scrum_master(self):
        response = self.create(role="SCRUM_MASTER")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["role"], "SCRUM_MASTER")

    def test_add_to_future_sprint(self):
        response = self.create(sprint=self.future_sprint.pk)
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

    def test_user_team_and_sprint_are_required(self):
        response = self.client.post("/api/memberships/", {}, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(set(response.data.keys()), {"user", "team", "sprint"})

    def test_second_team_in_same_sprint_is_rejected(self):
        self.create()
        response = self.create(team=self.team_b.pk)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("Team A", str(response.data["user"]))
        self.assertEqual(TeamMembership.objects.count(), 1)

    def test_other_team_in_another_sprint_is_allowed(self):
        self.create()
        response = self.create(team=self.team_b.pk, sprint=self.future_sprint.pk)
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

    def test_past_sprint_is_rejected(self):
        response = self.create(sprint=self.past_sprint.pk)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("sprint", response.data)

    def test_only_developers_can_be_added(self):
        po = User.objects.create_user(username="po2", role=User.Role.PRODUCT_OWNER)
        em = User.objects.get(username="em")  # default EM from the migration
        for user in (po, em):
            response = self.create(user=user.pk)
            self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
            self.assertIn("user", response.data)

    def test_deleted_user_is_rejected(self):
        self.dev.is_active = False
        self.dev.save()
        response = self.create()
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("user", response.data)

    def test_deleted_team_is_rejected(self):
        self.team_a.is_active = False
        self.team_a.save()
        response = self.create()
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("team", response.data)

    def test_unknown_role_is_rejected(self):
        response = self.create(role="BOSS")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("role", response.data)



class MembershipListApiTests(MembershipApiTestBase):
    def test_list_memberships_oldest_sprint_first(self):
        TeamMembership.objects.create(sprint=self.future_sprint, team=self.team_b, user=self.dev)
        TeamMembership.objects.create(sprint=self.past_sprint, team=self.team_a, user=self.dev)
        response = self.client.get("/api/memberships/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            [m["sprint"] for m in response.data], [self.past_sprint.pk, self.future_sprint.pk]
        )
        self.assertEqual(
            set(response.data[0].keys()),
            {"id", "user", "team", "sprint", "role",
             "user_name", "user_email", "user_is_active"},  
        )
        
    def test_deleted_developer_stays_in_past_sprints(self):
        self.dev.first_name, self.dev.last_name = "Ana", "Horvat"
        self.dev.save()
        TeamMembership.objects.create(sprint=self.past_sprint, team=self.team_a, user=self.dev)
        self.client.delete(f"/api/users/{self.dev.pk}/")

        response = self.client.get(f"/api/memberships/?sprint={self.past_sprint.pk}")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data), 1)
        self.assertEqual(response.data[0]["user_name"], "Ana Horvat")
        self.assertFalse(response.data[0]["user_is_active"])

    def test_filter_by_user(self):
        bob = User.objects.create_user(username="bob")
        TeamMembership.objects.create(sprint=self.current_sprint, team=self.team_a, user=self.dev)
        TeamMembership.objects.create(sprint=self.current_sprint, team=self.team_a, user=bob)
        response = self.client.get(f"/api/memberships/?user={bob.pk}")
        self.assertEqual([m["user"] for m in response.data], [bob.pk])

    def test_filter_by_user_rejects_non_ids(self):
        response = self.client.get("/api/memberships/?user=ana")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("user", response.data)

    def test_filter_by_sprint(self):
        bob = User.objects.create_user(username="bob")
        TeamMembership.objects.create(sprint=self.current_sprint, team=self.team_a, user=self.dev)
        TeamMembership.objects.create(sprint=self.future_sprint, team=self.team_b, user=bob)
        response = self.client.get(f"/api/memberships/?sprint={self.future_sprint.pk}")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual([m["user"] for m in response.data], [bob.pk])

    def test_filter_by_user_and_sprint(self):
        TeamMembership.objects.create(sprint=self.current_sprint, team=self.team_a, user=self.dev)
        TeamMembership.objects.create(sprint=self.future_sprint, team=self.team_b, user=self.dev)
        response = self.client.get(
            f"/api/memberships/?user={self.dev.pk}&sprint={self.current_sprint.pk}"
        )
        self.assertEqual([m["team"] for m in response.data], [self.team_a.pk])

    def test_filter_by_sprint_rejects_non_ids(self):
        response = self.client.get("/api/memberships/?sprint=current")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("sprint", response.data)


class MembershipDetailApiTests(MembershipApiTestBase):
    def setUp(self):
        super().setUp()
        self.membership = TeamMembership.objects.create(
            sprint=self.current_sprint, team=self.team_a, user=self.dev
        )
        self.url = f"/api/memberships/{self.membership.pk}/"

    def test_get_membership(self):
        response = self.client.get(self.url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["team"], self.team_a.pk)

    def test_unknown_membership_is_404(self):
        response = self.client.get("/api/memberships/9999/")
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_move_to_another_team(self):
        response = self.client.patch(self.url, {"team": self.team_b.pk}, format="json")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.membership.refresh_from_db()
        self.assertEqual(self.membership.team, self.team_b)

    def test_make_scrum_master(self):
        response = self.client.patch(self.url, {"role": "SCRUM_MASTER"}, format="json")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.membership.refresh_from_db()
        self.assertEqual(self.membership.role, TeamMembership.Role.SCRUM_MASTER)

    def test_second_scrum_master_in_a_team_is_rejected(self):
        self.client.patch(self.url, {"role": "SCRUM_MASTER"}, format="json")
        ben = User.objects.create_user(username="ben")
        other = TeamMembership.objects.create(
            sprint=self.current_sprint, team=self.team_a, user=ben
        )

        response = self.client.patch(
            f"/api/memberships/{other.pk}/", {"role": "SCRUM_MASTER"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("role", response.data)

    def test_scrum_masters_of_different_teams_are_allowed(self):
        self.client.patch(self.url, {"role": "SCRUM_MASTER"}, format="json")
        ben = User.objects.create_user(username="ben")
        other = TeamMembership.objects.create(
            sprint=self.current_sprint, team=self.team_b, user=ben
        )

        response = self.client.patch(
            f"/api/memberships/{other.pk}/", {"role": "SCRUM_MASTER"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_step_down_as_scrum_master(self):
        self.client.patch(self.url, {"role": "SCRUM_MASTER"}, format="json")

        response = self.client.patch(self.url, {"role": "DEVELOPER"}, format="json")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.membership.refresh_from_db()
        self.assertEqual(self.membership.role, TeamMembership.Role.DEVELOPER)

    def test_move_to_deleted_team_is_rejected(self):
        self.team_b.is_active = False
        self.team_b.save()
        response = self.client.patch(self.url, {"team": self.team_b.pk}, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("team", response.data)

    def test_user_cannot_be_changed(self):
        bob = User.objects.create_user(username="bob")
        response = self.client.patch(self.url, {"user": bob.pk}, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("user", response.data)

    def test_sprint_cannot_be_changed(self):
        response = self.client.patch(self.url, {"sprint": self.future_sprint.pk}, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("sprint", response.data)

    def test_put_is_not_allowed(self):
        response = self.client.put(self.url, {"team": self.team_b.pk}, format="json")
        self.assertEqual(response.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)

    def test_remove_from_team(self):
        response = self.client.delete(self.url)
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(TeamMembership.objects.filter(pk=self.membership.pk).exists())

    def test_past_sprint_cannot_be_changed_or_deleted(self):
        past = TeamMembership.objects.create(
            sprint=self.past_sprint, team=self.team_a, user=self.dev
        )
        url = f"/api/memberships/{past.pk}/"
        patch = self.client.patch(url, {"team": self.team_b.pk}, format="json")
        delete = self.client.delete(url)
        self.assertEqual(patch.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(delete.status_code, status.HTTP_400_BAD_REQUEST)
        past.refresh_from_db()
        self.assertEqual(past.team, self.team_a)

    def test_database_allows_only_one_scrum_master_per_team(self):
        from django.db import IntegrityError, transaction

        self.membership.role = TeamMembership.Role.SCRUM_MASTER
        self.membership.save()
        ben = User.objects.create_user(username="ben")
        with self.assertRaises(IntegrityError), transaction.atomic():
            TeamMembership.objects.create(
                sprint=self.current_sprint, team=self.team_a, user=ben,
                role=TeamMembership.Role.SCRUM_MASTER,
            )

class MembershipApplyToApiTests(MembershipApiTestBase):
    """apply_to: change only the selected sprint, or also the later ones."""

    def membership_in(self, sprint):
        return TeamMembership.objects.filter(user=self.dev, sprint=sprint).first()

    def test_create_for_this_sprint_only_by_default(self):
        response = self.create()
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertIsNone(self.membership_in(self.future_sprint))
        self.assertNotIn("apply_to", response.data)

    def test_create_for_following_sprints(self):
        TeamSprint.objects.create(team=self.team_a, sprint=self.future_sprint)
        response = self.create(apply_to="following", role="SCRUM_MASTER")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        future = self.membership_in(self.future_sprint)
        self.assertEqual(future.team, self.team_a)
        self.assertEqual(future.role, TeamMembership.Role.SCRUM_MASTER)
        self.assertIsNone(self.membership_in(self.past_sprint))

    def test_create_following_moves_later_sprints_to_this_team(self):
        # In Team B in the future sprint (e.g. copied from an older plan):
        # "this and following sprints" puts them in Team A there too.
        TeamSprint.objects.create(team=self.team_a, sprint=self.future_sprint)
        TeamMembership.objects.create(sprint=self.future_sprint, team=self.team_b, user=self.dev)
        response = self.create(apply_to="following")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(self.membership_in(self.future_sprint).team, self.team_a)
        self.assertEqual(
            TeamMembership.objects.filter(user=self.dev, sprint=self.future_sprint).count(), 1
        )

    def test_create_for_this_sprint_only_keeps_later_sprints(self):
        TeamMembership.objects.create(sprint=self.future_sprint, team=self.team_b, user=self.dev)
        self.create()
        self.assertEqual(self.membership_in(self.future_sprint).team, self.team_b)

    def test_unknown_apply_to_is_rejected(self):
        response = self.create(apply_to="forever")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("apply_to", response.data)

    def test_move_team_for_this_sprint_only(self):
        current = TeamMembership.objects.create(
            sprint=self.current_sprint, team=self.team_a, user=self.dev)
        TeamMembership.objects.create(sprint=self.future_sprint, team=self.team_a, user=self.dev)
        self.client.patch(f"/api/memberships/{current.pk}/",
                          {"team": self.team_b.pk}, format="json")
        self.assertEqual(self.membership_in(self.future_sprint).team, self.team_a)

    def test_move_team_for_following_sprints(self):
        TeamSprint.objects.create(team=self.team_b, sprint=self.future_sprint)
        TeamMembership.objects.create(sprint=self.past_sprint, team=self.team_a, user=self.dev)
        current = TeamMembership.objects.create(
            sprint=self.current_sprint, team=self.team_a, user=self.dev)
        TeamMembership.objects.create(sprint=self.future_sprint, team=self.team_a, user=self.dev)
        response = self.client.patch(
            f"/api/memberships/{current.pk}/",
            {"team": self.team_b.pk, "apply_to": "following"}, format="json")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(self.membership_in(self.future_sprint).team, self.team_b)
        self.assertEqual(self.membership_in(self.past_sprint).team, self.team_a)

    def test_move_makes_the_scrum_master_a_developer(self):
        TeamSprint.objects.create(team=self.team_b, sprint=self.future_sprint)
        current = TeamMembership.objects.create(
            sprint=self.current_sprint, team=self.team_a, user=self.dev,
            role=TeamMembership.Role.SCRUM_MASTER)
        TeamMembership.objects.create(
            sprint=self.future_sprint, team=self.team_a, user=self.dev,
            role=TeamMembership.Role.SCRUM_MASTER)
        response = self.client.patch(
            f"/api/memberships/{current.pk}/",
            {"team": self.team_b.pk, "apply_to": "following"}, format="json")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["role"], TeamMembership.Role.DEVELOPER)
        future = self.membership_in(self.future_sprint)
        self.assertEqual(future.team, self.team_b)
        self.assertEqual(future.role, TeamMembership.Role.DEVELOPER)

    def test_move_following_keeps_other_teams(self):
        team_c = Team.objects.create(name="Team C")
        current = TeamMembership.objects.create(
            sprint=self.current_sprint, team=self.team_a, user=self.dev)
        TeamMembership.objects.create(sprint=self.future_sprint, team=team_c, user=self.dev)
        self.client.patch(
            f"/api/memberships/{current.pk}/",
            {"team": self.team_b.pk, "apply_to": "following"}, format="json")
        self.assertEqual(self.membership_in(self.future_sprint).team, team_c)

    def test_remove_for_this_sprint_only(self):
        current = TeamMembership.objects.create(
            sprint=self.current_sprint, team=self.team_a, user=self.dev)
        TeamMembership.objects.create(sprint=self.future_sprint, team=self.team_a, user=self.dev)
        response = self.client.delete(f"/api/memberships/{current.pk}/")
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertIsNotNone(self.membership_in(self.future_sprint))

    def test_remove_for_following_sprints(self):
        current = TeamMembership.objects.create(
            sprint=self.current_sprint, team=self.team_a, user=self.dev)
        TeamMembership.objects.create(sprint=self.future_sprint, team=self.team_a, user=self.dev)
        response = self.client.delete(f"/api/memberships/{current.pk}/?apply_to=following")
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertIsNone(self.membership_in(self.current_sprint))
        self.assertIsNone(self.membership_in(self.future_sprint))

    def test_remove_following_keeps_other_teams(self):
        current = TeamMembership.objects.create(
            sprint=self.current_sprint, team=self.team_a, user=self.dev)
        TeamMembership.objects.create(sprint=self.future_sprint, team=self.team_b, user=self.dev)
        self.client.delete(f"/api/memberships/{current.pk}/?apply_to=following")
        self.assertEqual(self.membership_in(self.future_sprint).team, self.team_b)

    def test_remove_with_unknown_apply_to_is_rejected(self):
        current = TeamMembership.objects.create(
            sprint=self.current_sprint, team=self.team_a, user=self.dev)
        response = self.client.delete(f"/api/memberships/{current.pk}/?apply_to=forever")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIsNotNone(self.membership_in(self.current_sprint))

    