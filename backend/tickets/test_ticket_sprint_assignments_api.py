from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase

from teams.models import Team, TeamMembership, TeamSprint
from teams.test_sprint_fixtures import create_lifecycle_sprints

from .models import Ticket

User = get_user_model()


class TicketSprintAssignmentsApiTests(APITestCase):
    """Teams and assignees of a ticket in a sprint (BR-14, UC-12).

    Aurora is only in the current sprint, Nebula also in the next one. Ana is
    in Aurora and Marko in Nebula."""

    def setUp(self):
        _, self.sprint, self.next_sprint = create_lifecycle_sprints()
        self.aurora = Team.objects.create(name="Aurora")
        self.nebula = Team.objects.create(name="Nebula")
        self.outside = Team.objects.create(name="Outside")
        self.ana = User.objects.create_user(username="ana", role=User.Role.DEVELOPER)
        self.marko = User.objects.create_user(username="marko", role=User.Role.DEVELOPER)
        for team, user, sprint in [
            (self.aurora, self.ana, self.sprint),
            (self.nebula, self.marko, self.sprint),
            (self.nebula, self.marko, self.next_sprint),
        ]:
            TeamSprint.objects.create(team=team, sprint=sprint)
            TeamMembership.objects.create(team=team, user=user, sprint=sprint)
        self.ticket = Ticket.objects.create(
            type=Ticket.Type.STORY, title="Story", priority=1, sprint=self.sprint,
            created_by=User.objects.get(username="po"),
        )
        self.ticket.teams.set([self.aurora, self.nebula])
        self.ticket.assignees.set([self.ana, self.marko])

    def patch(self, **data):
        return self.client.patch(f"/api/tickets/{self.ticket.pk}/", data, format="json")

    def assert_ticket(self, teams, assignees):
        self.assertCountEqual(self.ticket.teams.all(), teams)
        self.assertCountEqual(self.ticket.assignees.all(), assignees)

    def assert_ok(self, response):
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)

    def assert_rejected(self, response, field, message):
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(response.data, {field: [message]})
        self.assert_ticket([self.aurora, self.nebula], [self.ana, self.marko])

    def test_moving_removes_teams_and_assignees_not_in_the_new_sprint(self):
        response = self.patch(sprint=self.next_sprint.pk)
        self.assert_ok(response)
        self.assertEqual(response.data["teams"], [self.nebula.pk])
        self.assertEqual(response.data["assignees"], [self.marko.pk])
        self.assert_ticket([self.nebula], [self.marko])

    def test_moving_with_the_old_teams_sent_also_removes_them(self):
        self.assert_ok(self.patch(sprint=self.next_sprint.pk,
                                  teams=[self.aurora.pk, self.nebula.pk]))
        self.assert_ticket([self.nebula], [self.marko])

    def test_moving_to_the_backlog_keeps_teams_and_assignees(self):
        self.assert_ok(self.patch(sprint=None))
        self.assert_ticket([self.aurora, self.nebula], [self.ana, self.marko])

    def test_team_not_in_the_sprint_cannot_be_added(self):
        response = self.patch(teams=[self.aurora.pk, self.nebula.pk, self.outside.pk])
        self.assert_rejected(response, "teams",
                             f'Team "Outside" is not in {self.sprint.name}.')

    def test_team_not_in_the_new_sprint_cannot_be_added_while_moving(self):
        response = self.patch(sprint=self.next_sprint.pk, teams=[self.outside.pk])
        self.assert_rejected(response, "teams",
                             f'Team "Outside" is not in {self.next_sprint.name}.')
        self.ticket.refresh_from_db()
        self.assertEqual(self.ticket.sprint, self.sprint)

    def test_any_team_can_be_added_in_the_backlog(self):
        self.patch(sprint=None)
        self.assert_ok(self.patch(teams=[self.outside.pk]))
        self.assert_ticket([self.outside], [self.ana, self.marko])

    def test_hand_over_removes_the_assignees_of_the_old_team(self):
        self.assert_ok(self.patch(teams=[self.nebula.pk]))
        self.assert_ticket([self.nebula], [self.marko])

    def test_removing_all_teams_removes_all_assignees(self):
        self.assert_ok(self.patch(teams=[]))
        self.assert_ticket([], [])

    def test_share_and_assign_a_developer_of_the_new_team_at_once(self):
        self.ticket.teams.set([self.aurora])
        self.ticket.assignees.set([self.ana])
        self.assert_ok(self.patch(teams=[self.aurora.pk, self.nebula.pk],
                                  assignees=[self.ana.pk, self.marko.pk]))
        self.assert_ticket([self.aurora, self.nebula], [self.ana, self.marko])

    def test_developer_of_another_team_cannot_be_assigned(self):
        eva = User.objects.create_user(username="eva", role=User.Role.DEVELOPER)
        response = self.patch(assignees=[self.ana.pk, self.marko.pk, eva.pk])
        self.assert_rejected(response, "assignees",
                             '"eva" is not in a team of this ticket.')

    def test_existing_mismatch_stays_when_something_else_changes(self):
        self.ticket.teams.set([self.aurora, self.outside])
        TeamMembership.objects.filter(user=self.ana).delete()
        teams = [self.aurora.pk, self.outside.pk]
        assignees = [self.ana.pk, self.marko.pk]
        for data in [
            {"title": "New title", "status": "IN_PROGRESS"},
            # forms send every field, also the ones that didn't change
            {"sprint": self.sprint.pk, "teams": teams, "assignees": assignees},
        ]:
            self.assert_ok(self.patch(**data))
            self.assert_ticket([self.aurora, self.outside], [self.ana, self.marko])

    def test_existing_team_outside_the_sprint_stays_when_another_is_added(self):
        self.ticket.teams.set([self.outside])
        self.assert_ok(self.patch(teams=[self.outside.pk, self.nebula.pk]))
        self.assert_ticket([self.outside, self.nebula], [self.marko])
