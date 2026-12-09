from django.db import transaction
from django.utils import timezone
from rest_framework import generics, status
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from teams.models import TeamMembership, TeamSprint, TeamSprintCapacity

from .models import Sprint
from .serializers import SprintSerializer


class SprintListCreateView(generics.ListCreateAPIView):
    """List sprints in start-date order or create a sprint.

    A new sprint starts with the same teams as the sprint before it:
    every active team of that sprint is copied (also the ones without
    members), and every membership of that sprint is copied (only active Developers in
    active teams), so stable teams don't have to be set up again. A team's
    refined capacity (set by the EM) is copied too; teams without one keep
    using the calculated capacity.
    """

    serializer_class = SprintSerializer

    def get_queryset(self):
        return Sprint.objects.all().order_by("start_date")
    
    

    def perform_create(self, serializer):
        with transaction.atomic():
            sprint = serializer.save()
            previous = (
                Sprint.objects.filter(start_date__lt=sprint.start_date)
                .order_by("-start_date")
                .first()
            )
            if previous is None:
                return
            TeamSprint.objects.bulk_create([
                TeamSprint(team_id=team_sprint.team_id, sprint=sprint)
                for team_sprint in TeamSprint.objects.filter(
                    sprint=previous, team__is_active=True
                )
            ])
            memberships = TeamMembership.objects.filter(
                sprint=previous,
                user__is_active=True,
                user__role="DEVELOPER",
                team__is_active=True,
            )
            TeamMembership.objects.bulk_create([
                TeamMembership(
                    user_id=membership.user_id,
                    team_id=membership.team_id,
                    sprint=sprint,
                    # Scrum Master is self-assigned again each sprint.
                    role=TeamMembership.Role.DEVELOPER,
                )
                for membership in memberships
            ])
            # A team the EM refined keeps that capacity in the new sprint;
            # the others go on with the calculated one.
            TeamSprintCapacity.objects.bulk_create([
                TeamSprintCapacity(
                    team_id=capacity.team_id,
                    sprint=sprint,
                    refined_points=capacity.refined_points,
                )
                for capacity in TeamSprintCapacity.objects.filter(
                    sprint=previous,
                    team__in=memberships.values("team"),
                )
            ])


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
