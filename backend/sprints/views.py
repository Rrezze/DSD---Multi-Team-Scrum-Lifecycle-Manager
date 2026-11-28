from django.utils import timezone
from rest_framework import generics, status
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from .models import Sprint
from .serializers import SprintSerializer


class SprintListCreateView(generics.ListCreateAPIView):
    """List sprints in start-date order or create a sprint."""

    serializer_class = SprintSerializer

    def get_queryset(self):
        return Sprint.objects.all().order_by("start_date")


class SprintDetailView(generics.RetrieveUpdateDestroyAPIView):
    """Retrieve, partially update, or delete a sprint."""

    queryset = Sprint.objects.all()
    serializer_class = SprintSerializer
    http_method_names = ["get", "patch", "delete"]

    def destroy(self, request, *args, **kwargs):
        sprint = self.get_object()
        today = timezone.localdate()
        if sprint.end_date < today:
            raise ValidationError({"detail": "Past sprints cannot be deleted."})
        if sprint.start_date <= today <= sprint.end_date:
            raise ValidationError({"detail": "The current sprint cannot be deleted."})

        self.perform_destroy(sprint)
        return Response(status=status.HTTP_204_NO_CONTENT)
