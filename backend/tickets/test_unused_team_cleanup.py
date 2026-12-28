from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase

from teams.models import Team, TeamMembership, TeamSprint
from teams.test_sprint_fixtures import create_lifecycle_sprints

from .models import Ticket

User = get_user_model()


class UnusedTeamCleanupTests(APITestCase):
    """A deleted team is kept while tickets use it, and deleted for good when
    the last one lets go of it."""

    def setUp(self):
        self.po = User.objects.get(username="po")
        self.past, self.current, self.future = create_lifecycle_sprints()
        # Deleted, in no sprint: only its tickets keep it.
        self.team = Team.objects.create(name="Team A", is_active=False)
        self.other = Team.objects.create(name="Team B")

    def ticket(self, *teams, **fields):
        data = {"type": Ticket.Type.STORY, "title": "Ticket", "priority": 1}
        ticket = Ticket.objects.create(created_by=self.po, **{**data, **fields})
        ticket.teams.set(teams)
        return ticket

    def patch(self, ticket, expected=status.HTTP_200_OK, **data):
        response = self.client.patch(f"/api/tickets/{ticket.pk}/", data, format="json")
        self.assertEqual(response.status_code, expected)
        return response

    def delete(self, ticket):
        response = self.client.delete(f"/api/tickets/{ticket.pk}/")
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)

    def assertKept(self, team=None):
        self.assertTrue(Team.objects.filter(pk=(team or self.team).pk).exists())

    def assertGone(self, team=None):
        self.assertFalse(Team.objects.filter(pk=(team or self.team).pk).exists())

    # Deleting the team

    def test_deleting_a_team_with_an_open_ticket_deactivates_it(self):
        for ticket_status in Ticket.Status.values:
            with self.subTest(status=ticket_status):
                team = Team.objects.create(name=f"Team {ticket_status}")
                TeamSprint.objects.create(team=team, sprint=self.current)
                ticket = self.ticket(team, status=ticket_status)
                self.client.delete(f"/api/teams/{team.pk}/")
                team.refresh_from_db()
                self.assertFalse(team.is_active)
                self.assertEqual(list(ticket.teams.all()), [team])

    # Taking the team off a ticket

    def test_removing_it_from_its_last_ticket_deletes_it(self):
        ticket = self.ticket(self.team)
        response = self.patch(ticket, teams=[])
        self.assertEqual(response.data["teams"], [])
        self.assertGone()

    def test_it_is_kept_until_the_second_ticket_lets_go(self):
        first, second = self.ticket(self.team), self.ticket(self.team)
        self.patch(first, teams=[])
        self.assertKept()
        self.patch(second, teams=[])
        self.assertGone()

    def test_replacing_it_with_another_team_deletes_it(self):
        ticket = self.ticket(self.team)
        response = self.patch(ticket, teams=[self.other.pk])
        self.assertEqual(response.data["teams"], [self.other.pk])
        self.assertGone()
        self.assertKept(self.other)

    def test_removing_one_of_two_deleted_teams_keeps_the_other(self):
        second = Team.objects.create(name="Team C", is_active=False)
        ticket = self.ticket(self.team, second)
        self.patch(ticket, teams=[second.pk])
        self.assertGone()
        self.assertKept(second)

    def test_removing_two_deleted_teams_at_once_deletes_both(self):
        second = Team.objects.create(name="Team C", is_active=False)
        self.patch(self.ticket(self.team, second), teams=[])
        self.assertGone()
        self.assertGone(second)

    # Deleting tickets

    def test_deleting_its_last_ticket_deletes_it(self):
        self.delete(self.ticket(self.team))
        self.assertGone()

    def test_deleting_one_of_two_tickets_keeps_it(self):
        first, second = self.ticket(self.team), self.ticket(self.team)
        self.delete(first)
        self.assertKept()
        self.assertEqual(list(second.teams.all()), [self.team])

    def test_deleting_an_epic_deletes_the_teams_of_everything_under_it(self):
        task_team = Team.objects.create(name="Team C", is_active=False)
        epic = self.ticket(type=Ticket.Type.EPIC)
        story = self.ticket(self.team, parent=epic)
        self.ticket(task_team, type=Ticket.Type.TASK, parent=story)
        self.delete(epic)
        self.assertGone()
        self.assertGone(task_team)

    def test_deleting_an_epic_keeps_a_team_another_ticket_uses(self):
        epic = self.ticket(type=Ticket.Type.EPIC)
        self.ticket(self.team, parent=epic)
        self.ticket(self.team)
        self.delete(epic)
        self.assertKept()

    # Teams that are kept

    def test_active_team_is_kept(self):
        self.patch(self.ticket(self.other), teams=[])
        self.delete(self.ticket(self.other))
        self.assertKept(self.other)

    def test_team_in_an_ended_sprint_is_kept(self):
        TeamSprint.objects.create(team=self.team, sprint=self.past)
        self.patch(self.ticket(self.team), teams=[])
        self.delete(self.ticket(self.team))
        self.assertKept()

    def test_team_with_past_members_is_kept(self):
        ana = User.objects.create_user(username="ana")
        TeamMembership.objects.create(team=self.team, sprint=self.past, user=ana)
        self.patch(self.ticket(self.team), teams=[])
        self.delete(self.ticket(self.team))
        self.assertKept()
        self.assertTrue(TeamMembership.objects.filter(user=ana).exists())

    def test_failed_patch_changes_nothing(self):
        ticket = self.ticket(self.team)
        self.patch(ticket, status.HTTP_400_BAD_REQUEST, teams=[], status="BOGUS")
        self.assertKept()
        self.assertEqual(list(ticket.teams.all()), [self.team])

    def test_patch_without_teams_keeps_it(self):
        ticket = self.ticket(self.team)
        self.patch(ticket, title="New title")
        self.patch(ticket, teams=[self.team.pk])
        self.assertKept()
        self.assertEqual(list(ticket.teams.all()), [self.team])

    def test_an_unrelated_deleted_team_is_not_touched(self):
        # Only the teams the ticket loses are checked.
        unrelated = Team.objects.create(name="Team C", is_active=False)
        self.patch(self.ticket(self.team), teams=[])
        self.assertKept(unrelated)

    def test_default_team_of_its_users_becomes_empty(self):
        ana = User.objects.create_user(username="ana", default_team=self.team)
        self.patch(self.ticket(self.team), teams=[])
        ana.refresh_from_db()
        self.assertIsNone(ana.default_team)

    # The whole flow

    def test_full_flow_through_the_api(self):
        response = self.client.post("/api/teams/", {
            "name": "Rockets", "sprint": self.current.pk, "apply_to": "following",
        }, format="json")
        team = Team.objects.get(pk=response.data["id"])
        done, still_open = self.ticket(), self.ticket()
        self.patch(done, teams=[team.pk], status="DONE")
        self.patch(still_open, teams=[team.pk])

        response = self.client.delete(
            f"/api/teams/{team.pk}/?sprint={self.current.pk}&apply_to=following"
        )
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        team.refresh_from_db()
        self.assertFalse(team.is_active)

        self.patch(done, teams=[])
        self.assertKept(team)
        self.patch(still_open, teams=[self.other.pk])
        self.assertGone(team)
        self.assertEqual(
            self.client.get(f"/api/teams/{team.pk}/").status_code,
            status.HTTP_404_NOT_FOUND,
        )

        response = self.client.post("/api/teams/", {"name": "Rockets"}, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertNotEqual(response.data["id"], team.pk)
