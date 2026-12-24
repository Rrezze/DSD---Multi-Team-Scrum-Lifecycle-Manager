from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase

from sprints.models import Sprint
from versions.models import Version

from .models import Ticket

URL = "/api/tickets/reorder/"


class ReorderBacklogApiTests(APITestCase):
    def setUp(self):
        self.po = get_user_model().objects.get(username="po")
        self.client.credentials(HTTP_X_USER_ID=str(self.po.pk))
        self.a = self.make_ticket("A", 1)
        self.b = self.make_ticket("B", 2)
        self.c = self.make_ticket("C", 3)

    def make_ticket(self, title, priority, **kwargs):
        data = {"type": Ticket.Type.STORY, "title": title, "priority": priority,
                "created_by": self.po}
        data.update(kwargs)
        return Ticket.objects.create(**data)

    def reorder(self, ticket_id, target_ticket_id, placement="before"):
        return self.client.post(
            URL,
            {
                "ticket_id": ticket_id,
                "target_ticket_id": target_ticket_id,
                "placement": placement,
            },
            format="json",
        )

    def backlog_titles(self):
        return [t["title"] for t in self.client.get("/api/tickets/?sprint=none").data]

    def assert_order_unchanged(self):
        self.assertEqual(self.backlog_titles(), ["A", "B", "C"])

    def test_new_order_is_saved(self):
        response = self.reorder(self.c.pk, self.a.pk)
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual([t["title"] for t in response.data], ["C", "A", "B"])
        self.assertEqual([t["priority"] for t in response.data], [1, 2, 3])
        self.assertEqual(self.backlog_titles(), ["C", "A", "B"])

    def test_move_after_target(self):
        response = self.reorder(self.a.pk, self.b.pk, "after")
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual([t["title"] for t in response.data], ["B", "A", "C"])
        self.assertEqual(self.backlog_titles(), ["B", "A", "C"])

    def test_new_ticket_still_goes_to_the_bottom_after_reorder(self):
        self.reorder(self.c.pk, self.a.pk)
        self.client.post("/api/tickets/", {"type": "TASK", "title": "D"}, format="json")
        self.assertEqual(self.backlog_titles(), ["C", "A", "B", "D"])

    def test_filtered_reorder_before_anchor_preserves_hidden_ticket_order(self):
        found_in = Version.objects.get(is_current=True)
        hidden_between = self.make_ticket(
            "Filtered out", 2, type=Ticket.Type.BUG, found_in=found_in
        )
        self.b.priority = 3
        self.b.save(update_fields=["priority"])
        self.c.priority = 4
        self.c.save(update_fields=["priority"])
        hidden_after = self.make_ticket(
            "Also filtered out", 5, type=Ticket.Type.BUG, found_in=found_in
        )

        response = self.reorder(self.c.pk, self.b.pk, "before")

        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(
            [ticket["title"] for ticket in response.data],
            ["A", "Filtered out", "C", "B", "Also filtered out"],
        )
        self.assertLess(hidden_between.priority, hidden_after.priority)

    def test_filtered_reorder_after_last_visible_anchor(self):
        found_in = Version.objects.get(is_current=True)
        hidden_between = self.make_ticket(
            "Filtered out", 2, type=Ticket.Type.BUG, found_in=found_in
        )
        self.b.priority = 3
        self.b.save(update_fields=["priority"])
        self.c.priority = 4
        self.c.save(update_fields=["priority"])
        hidden_after = self.make_ticket(
            "Also filtered out", 5, type=Ticket.Type.BUG, found_in=found_in
        )

        response = self.reorder(self.a.pk, self.c.pk, "after")

        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(
            [ticket["title"] for ticket in response.data],
            ["Filtered out", "B", "C", "A", "Also filtered out"],
        )
        self.assertLess(hidden_between.priority, hidden_after.priority)

    def test_reorder_can_include_unfinished_tickets_in_a_sprint(self):
        sprint = Sprint.objects.create(name="Sprint 1", start_date="2026-11-02",
                                       end_date="2026-11-15")
        in_sprint = self.make_ticket("In sprint", 4, sprint=sprint)
        response = self.reorder(in_sprint.pk, self.b.pk)
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(
            [ticket["title"] for ticket in response.data],
            ["A", "In sprint", "B", "C"],
        )
        in_sprint.refresh_from_db()
        self.assertEqual(in_sprint.priority, 2)

    def test_reorder_leaves_done_sprint_tickets_out(self):
        sprint = Sprint.objects.create(name="Sprint 1", start_date="2026-11-02",
                                       end_date="2026-11-15")
        done_ticket = self.make_ticket(
            "Done in sprint", 4, sprint=sprint, status=Ticket.Status.DONE
        )
        response = self.reorder(self.c.pk, self.a.pk)
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        done_ticket.refresh_from_db()
        self.assertEqual(done_ticket.priority, 4)

    def test_done_ticket_from_a_sprint_is_rejected(self):
        sprint = Sprint.objects.create(name="Sprint 1", start_date="2026-11-02",
                                       end_date="2026-11-15")
        done_ticket = self.make_ticket(
            "Done in sprint", 4, sprint=sprint, status=Ticket.Status.DONE
        )
        response = self.reorder(done_ticket.pk, self.a.pk)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assert_order_unchanged()

    def test_unknown_ticket_is_rejected(self):
        response = self.reorder(9999, self.a.pk)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("ticket_id", response.data)
        self.assert_order_unchanged()

    def test_unknown_target_ticket_is_rejected(self):
        response = self.reorder(self.a.pk, 9999)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("target_ticket_id", response.data)
        self.assert_order_unchanged()

    def test_cannot_reorder_ticket_relative_to_itself(self):
        response = self.reorder(self.a.pk, self.a.pk)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("target_ticket_id", response.data)
        self.assert_order_unchanged()

    def test_reorder_fields_are_required(self):
        response = self.client.post(URL, {}, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("ticket_id", response.data)
        self.assertIn("target_ticket_id", response.data)
        self.assertIn("placement", response.data)

    def test_placement_must_be_before_or_after(self):
        response = self.reorder(self.a.pk, self.b.pk, "beside")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("placement", response.data)
        self.assert_order_unchanged()

    def test_cannot_reorder_when_product_backlog_is_empty(self):
        Ticket.objects.all().delete()
        response = self.reorder(9999, 1)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
