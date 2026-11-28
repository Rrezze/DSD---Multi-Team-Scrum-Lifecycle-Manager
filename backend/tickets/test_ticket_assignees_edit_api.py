from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase

from .models import Ticket

User = get_user_model()


class TicketAssigneesEditApiTests(APITestCase):
    def setUp(self):
        self.po = User.objects.get(username="po")
        self.ticket = Ticket.objects.create(
            type=Ticket.Type.TASK, title="Task", priority=1, created_by=self.po
        )
        self.ana = User.objects.create_user(username="ana", role=User.Role.DEVELOPER)
        self.marko = User.objects.create_user(username="marko", role=User.Role.DEVELOPER)
        self.em = User.objects.create_user(username="em", role=User.Role.ENGINEERING_MANAGER)
        self.url = f"/api/tickets/{self.ticket.pk}/"

    def patch(self, **data):
        return self.client.patch(self.url, data, format="json")

    def assignee_ids(self):
        return set(self.ticket.assignees.values_list("pk", flat=True))

    def test_assign_one_developer(self):
        response = self.patch(assignees=[self.ana.pk])
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(response.data["assignees"], [self.ana.pk])

    def test_assign_two_developers(self):
        response = self.patch(assignees=[self.ana.pk, self.marko.pk])
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(self.assignee_ids(), {self.ana.pk, self.marko.pk})

    def test_hand_over_replaces_assignees(self):
        self.patch(assignees=[self.ana.pk])
        self.patch(assignees=[self.marko.pk])
        self.assertEqual(self.assignee_ids(), {self.marko.pk})

    def test_empty_list_removes_everyone(self):
        self.patch(assignees=[self.ana.pk])
        response = self.patch(assignees=[])
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(self.assignee_ids(), set())

    def test_po_and_em_cannot_be_assigned(self):
        for user in [self.po, self.em]:
            response = self.patch(assignees=[user.pk])
            self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
            self.assertEqual(response.data["assignees"],
                             [f'"{user.username}" is not an active Developer.'])
        self.assertEqual(self.assignee_ids(), set())

    def test_deactivated_user_cannot_be_assigned_but_can_stay(self):
        self.patch(assignees=[self.ana.pk])
        self.ana.is_active = False
        self.ana.save()
        response = self.patch(assignees=[self.ana.pk, self.marko.pk])
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.ticket.assignees.set([self.marko])
        response = self.patch(assignees=[self.ana.pk])
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_unknown_user_is_rejected(self):
        response = self.patch(assignees=[9999])
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("assignees", response.data)
