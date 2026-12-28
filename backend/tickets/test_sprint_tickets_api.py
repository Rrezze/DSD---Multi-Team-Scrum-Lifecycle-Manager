from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase

from teams.models import Team
from teams.test_sprint_fixtures import create_lifecycle_sprints

from .models import Ticket

URL = "/api/tickets/"


class SprintTicketsApiTests(APITestCase):
    def setUp(self):
        self.po = get_user_model().objects.get(username="po")
        # Sprints can't overlap, so the helper picks dates around the fixed sprint.
        _, self.sprint, self.other_sprint = create_lifecycle_sprints()
        self.team_a = Team.objects.create(name="Team A")
        self.team_b = Team.objects.create(name="Team B")

        self.make_ticket("backlog", 1)
        self.make_ticket("only A", 2, sprint=self.sprint, teams=[self.team_a])
        self.make_ticket("A and B", 3, sprint=self.sprint, teams=[self.team_a, self.team_b],
                         status=Ticket.Status.IN_PROGRESS)
        self.make_ticket("no team yet", 4, sprint=self.sprint)
        self.make_ticket("next sprint", 5, sprint=self.other_sprint, teams=[self.team_a])

    def make_ticket(self, title, priority, teams=(), **kwargs):
        ticket = Ticket.objects.create(type=Ticket.Type.STORY, title=title,
                                       priority=priority, created_by=self.po, **kwargs)
        ticket.teams.set(teams)
        return ticket

    def titles(self, query=""):
        response = self.client.get(URL + query)
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        return [ticket["title"] for ticket in response.data]

    def test_tickets_of_a_sprint(self):
        self.assertEqual(self.titles(f"?sprint={self.sprint.pk}"),
                         ["only A", "A and B", "no team yet"])

    def test_with_sprint_none_only_the_backlog_is_returned(self):
        self.assertEqual(self.titles("?sprint=none"), ["backlog"])

    def test_without_sprint_tickets_of_all_sprints_are_returned(self):
        self.assertEqual(
            self.titles(), ["backlog", "only A", "A and B", "no team yet", "next sprint"]
        )

    def test_tickets_of_a_team_in_a_sprint(self):
        self.assertEqual(self.titles(f"?sprint={self.sprint.pk}&team={self.team_a.pk}"),
                         ["only A", "A and B"])

    def test_shared_ticket_shows_up_once_on_each_team_board(self):
        self.assertEqual(self.titles(f"?sprint={self.sprint.pk}&team={self.team_b.pk}"),
                         ["A and B"])

    def test_sprint_tickets_no_team_has_taken(self):
        self.assertEqual(self.titles(f"?sprint={self.sprint.pk}&team=none"), ["no team yet"])

    def test_sprint_filter_with_status(self):
        self.assertEqual(self.titles(f"?sprint={self.sprint.pk}&status=IN_PROGRESS"),
                         ["A and B"])

    def test_unknown_sprint_is_rejected(self):
        for value in ["abc", "9999"]:
            response = self.client.get(URL + f"?sprint={value}")
            self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
            self.assertEqual(response.data["sprint"],
                             [f"Unknown sprint '{value}'. Use a sprint id or 'none'."])
