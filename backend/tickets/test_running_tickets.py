from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase

from teams.models import Team, TeamMembership, TeamSprint
from teams.test_sprint_fixtures import create_lifecycle_sprints

from .models import Ticket

User = get_user_model()
S = Ticket.Status


class RunningTicketsTests(APITestCase):
    """PB-27: a warning when a team has more than 1.5 tickets In Progress or
    In QA per member, e.g. 8 tickets for 5 people. Team A has 5 members and
    Team B 2 in the current sprint."""

    def setUp(self):
        self.past, self.current, self.future = create_lifecycle_sprints()
        self.po = User.objects.get(username="po")
        self.team_a = Team.objects.create(name="Team A")
        self.team_b = Team.objects.create(name="Team B")
        for team in (self.team_a, self.team_b):
            TeamSprint.objects.create(team=team, sprint=self.current)
        for i in range(5):
            user = User.objects.create_user(username=f"a{i}")
            TeamMembership.objects.create(user=user, team=self.team_a, sprint=self.current)
        for i in range(2):
            user = User.objects.create_user(username=f"b{i}")
            TeamMembership.objects.create(user=user, team=self.team_b, sprint=self.current)
        self.priority = 0

    def ticket(self, ticket_status, teams, sprint=None):
        self.priority += 1
        ticket = Ticket.objects.create(
            type=Ticket.Type.TASK, title=f"Ticket {self.priority}", priority=self.priority,
            created_by=self.po, sprint=sprint or self.current, status=ticket_status,
        )
        ticket.teams.set(teams)
        return ticket

    def running(self, team=None):
        url = f"/api/teams/running/?sprint={self.current.pk}"
        if team:
            url += f"&team={team.pk}"
        response = self.client.get(url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        return {entry["team_name"]: entry for entry in response.data}

    def test_counts_in_progress_and_in_qa_per_team(self):
        for ticket_status in (S.IN_PROGRESS, S.IN_PROGRESS, S.IN_QA):
            self.ticket(ticket_status, [self.team_a])
        for ticket_status in (S.TODO, S.WAITING_FOR_QA, S.DONE):
            self.ticket(ticket_status, [self.team_a])
        # other sprints and other teams don't count
        self.ticket(S.IN_PROGRESS, [self.team_a], sprint=self.future)
        self.ticket(S.IN_PROGRESS, [self.team_b])

        teams = self.running()
        self.assertEqual(teams["Team A"], {
            "team": self.team_a.pk, "team_name": "Team A", "members": 5,
            "running_tickets": 3, "max_running_tickets": 7,
            "too_many_running": False, "warning": "",
        })
        self.assertEqual(teams["Team B"]["running_tickets"], 1)

    def test_warning_when_more_than_one_and_a_half_per_member(self):
        for _ in range(7):
            self.ticket(S.IN_PROGRESS, [self.team_a])
        self.assertFalse(self.running()["Team A"]["too_many_running"])

        self.ticket(S.IN_QA, [self.team_a])
        team_a = self.running()["Team A"]
        self.assertTrue(team_a["too_many_running"])
        self.assertEqual(team_a["warning"], "This team has 5 people and 8 tickets running")

    def test_a_ticket_of_two_teams_counts_for_both(self):
        for _ in range(4):
            self.ticket(S.IN_PROGRESS, [self.team_a, self.team_b])
        teams = self.running()
        self.assertEqual(teams["Team A"]["running_tickets"], 4)
        self.assertEqual(teams["Team B"]["running_tickets"], 4)
        self.assertFalse(teams["Team A"]["too_many_running"])
        self.assertTrue(teams["Team B"]["too_many_running"])

    def test_team_without_members_but_running_tickets(self):
        team_c = Team.objects.create(name="Team C")
        self.ticket(S.IN_PROGRESS, [team_c])
        team = self.running()["Team C"]
        self.assertEqual(team["members"], 0)
        self.assertTrue(team["too_many_running"])
        self.assertEqual(team["warning"], "This team has 0 people and 1 tickets running")

    def test_one_person_is_singular(self):
        team_c = Team.objects.create(name="Team C")
        user = User.objects.create_user(username="solo")
        TeamMembership.objects.create(user=user, team=team_c, sprint=self.current)
        self.ticket(S.IN_PROGRESS, [team_c])
        self.ticket(S.IN_QA, [team_c])
        self.assertEqual(
            self.running()["Team C"]["warning"], "This team has 1 person and 2 tickets running"
        )

    def test_only_one_team(self):
        self.ticket(S.IN_PROGRESS, [self.team_a, self.team_b])
        self.assertEqual(list(self.running(self.team_b)), ["Team B"])

    def test_sprint_is_required_and_must_exist(self):
        self.assertEqual(
            self.client.get("/api/teams/running/").status_code, status.HTTP_400_BAD_REQUEST
        )
        self.assertEqual(
            self.client.get("/api/teams/running/?sprint=abc").status_code,
            status.HTTP_400_BAD_REQUEST,
        )
        self.assertEqual(
            self.client.get(f"/api/teams/running/?sprint={self.current.pk}&team=x").status_code,
            status.HTTP_400_BAD_REQUEST,
        )
        self.assertEqual(
            self.client.get("/api/teams/running/?sprint=9999").status_code,
            status.HTTP_404_NOT_FOUND,
        )

    def test_moving_a_ticket_returns_the_warning_but_is_not_blocked(self):
        for _ in range(3):
            self.ticket(S.IN_PROGRESS, [self.team_b])
        ticket = self.ticket(S.TODO, [self.team_b])

        response = self.client.patch(
            f"/api/tickets/{ticket.pk}/", {"status": S.IN_PROGRESS}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["status"], S.IN_PROGRESS)
        ticket.refresh_from_db()
        self.assertEqual(ticket.status, S.IN_PROGRESS)
        self.assertEqual(len(response.data["running_warnings"]), 1)
        self.assertEqual(
            response.data["running_warnings"][0]["warning"],
            "This team has 2 people and 4 tickets running",
        )

    def test_no_warning_when_there_are_few_enough(self):
        ticket = self.ticket(S.TODO, [self.team_a])
        response = self.client.patch(
            f"/api/tickets/{ticket.pk}/", {"status": S.IN_PROGRESS}, format="json"
        )
        self.assertEqual(response.data["running_warnings"], [])

    def test_no_warning_when_a_ticket_stops_running(self):
        for _ in range(4):
            self.ticket(S.IN_PROGRESS, [self.team_b])
        ticket = self.ticket(S.IN_PROGRESS, [self.team_b])
        response = self.client.patch(
            f"/api/tickets/{ticket.pk}/", {"status": S.DONE}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        # finishing work is never warned about, even if the team is still over
        self.assertEqual(response.data["running_warnings"], [])

    def test_no_warning_when_only_the_title_changes(self):
        for _ in range(4):
            self.ticket(S.IN_PROGRESS, [self.team_b])
        ticket = self.ticket(S.IN_PROGRESS, [self.team_b])
        response = self.client.patch(
            f"/api/tickets/{ticket.pk}/", {"title": "New title"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        # Team B is over the limit, but the edit didn't change anything about it
        self.assertEqual(response.data["running_warnings"], [])

    def test_warning_when_moved_into_the_sprint(self):
        for _ in range(3):
            self.ticket(S.IN_PROGRESS, [self.team_b])
        ticket = self.ticket(S.IN_PROGRESS, [self.team_b], sprint=self.future)
        response = self.client.patch(
            f"/api/tickets/{ticket.pk}/", {"sprint": self.current.pk}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            [w["team_name"] for w in response.data["running_warnings"]], ["Team B"]
        )

    def test_warning_when_a_team_is_added(self):
        for _ in range(3):
            self.ticket(S.IN_PROGRESS, [self.team_b])
        ticket = self.ticket(S.IN_PROGRESS, [self.team_a])
        response = self.client.patch(
            f"/api/tickets/{ticket.pk}/",
            {"teams": [self.team_a.pk, self.team_b.pk]},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            [w["team_name"] for w in response.data["running_warnings"]], ["Team B"]
        )

    def test_running_warnings_are_in_the_api_docs(self):
        response = self.client.get("/api/schema/?format=json")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        schema = response.json()
        patch = schema["paths"]["/api/tickets/{id}/"]["patch"]
        ref = patch["responses"]["200"]["content"]["application/json"]["schema"]["$ref"]
        component = schema["components"]["schemas"][ref.split("/")[-1]]
        self.assertIn("running_warnings", component["properties"])
        self.assertIn("/api/teams/running/", schema["paths"])
