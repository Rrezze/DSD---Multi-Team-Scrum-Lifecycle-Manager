from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase

from .models import Ticket

URL = "/api/tickets/"


class PriorityLevelApiTests(APITestCase):
    def setUp(self):
        self.po = get_user_model().objects.get(username="po")
        self.client.credentials(HTTP_X_USER_ID=str(self.po.pk))

    def make_ticket(self, title, priority, **kwargs):
        data = {"type": Ticket.Type.STORY, "title": title, "priority": priority,
                "created_by": self.po}
        data.update(kwargs)
        return Ticket.objects.create(**data)

    def test_new_ticket_is_medium_by_default(self):
        response = self.client.post(URL, {"type": "STORY", "title": "New"}, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["priority_level"], "MEDIUM")

    def test_create_with_priority_level(self):
        response = self.client.post(
            URL, {"type": "STORY", "title": "Urgent", "priority_level": "HIGH"}, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["priority_level"], "HIGH")

    def test_unknown_priority_level_is_rejected(self):
        response = self.client.post(
            URL, {"type": "STORY", "title": "X", "priority_level": "URGENT"}, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("priority_level", response.data)

    def test_edit_priority_level(self):
        ticket = self.make_ticket("A", 1)
        response = self.client.patch(
            f"{URL}{ticket.pk}/", {"priority_level": "LOW"}, format="json")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        ticket.refresh_from_db()
        self.assertEqual(ticket.priority_level, Ticket.PriorityLevel.LOW)

    def test_same_level_keeps_backlog_order(self):
        self.make_ticket("second", 2, priority_level="HIGH")
        self.make_ticket("first", 1, priority_level="HIGH")
        response = self.client.get(URL)
        self.assertEqual([t["title"] for t in response.data], ["first", "second"])


class BacklogPriorityAndPointsFilterApiTests(APITestCase):
    def setUp(self):
        po = get_user_model().objects.get(username="po")

        def make(title, priority, points, level):
            Ticket.objects.create(type=Ticket.Type.STORY, title=title, priority=priority,
                                  estimate_points=points, priority_level=level,
                                  created_by=po)

        make("small high", 1, 1, "HIGH")
        make("medium", 2, 3, "MEDIUM")
        make("big high", 3, 8, "HIGH")
        make("not estimated", 4, None, "LOW")

    def titles(self, query):
        response = self.client.get(URL + query)
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        return [t["title"] for t in response.data]

    def test_filter_by_priority_level(self):
        self.assertEqual(self.titles("?priority_level=HIGH"), ["small high", "big high"])

    def test_unknown_priority_level_filter_is_400(self):
        response = self.client.get(URL + "?priority_level=URGENT")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_points_max(self):
        self.assertEqual(self.titles("?points_max=3"), ["small high", "medium"])

    def test_points_min(self):
        self.assertEqual(self.titles("?points_min=3"), ["medium", "big high"])

    def test_points_range(self):
        self.assertEqual(self.titles("?points_min=2&points_max=5"), ["medium"])

    def test_points_must_be_a_number(self):
        response = self.client.get(URL + "?points_max=abc")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("points_max", response.data)

    def test_filters_combine(self):
        self.assertEqual(self.titles("?priority_level=HIGH&points_max=3"), ["small high"])