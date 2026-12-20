from django.db import transaction
from django.utils import timezone
from rest_framework import generics, status
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from teams.models import Team, TeamMembership, TeamSprint, TeamSprintCapacity
from users.models import User

from .models import Sprint
from .serializers import SprintSerializer


class SprintListCreateView(generics.ListCreateAPIView):
    """List sprints in start-date order or create a sprint.

    A new sprint starts with the active teams of the sprint before it (also
    the ones without members). Its members are not copied from that sprint:
    every active Developer is put in their default team (User.default_team),
    and a team with a default refined capacity (Team.default_refined_points)
    starts with it; the others use the calculated capacity. Both defaults
    are set only by changes made with apply_to=following, so a change made
    for one sprint only doesn't carry over into new sprints.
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
            # The active teams of the sprint before it go on in the new one.
            teams = Team.objects.filter(team_sprints__sprint=previous, is_active=True)
            TeamSprint.objects.bulk_create([
                TeamSprint(team=team, sprint=sprint) for team in teams
            ])
            # Each active Developer goes in their default team.
            members = User.objects.filter(
                is_active=True,
                role=User.Role.DEVELOPER,
                default_team__in=teams,
            )
            TeamMembership.objects.bulk_create([
                TeamMembership(
                    user=user,
                    team_id=user.default_team_id,
                    sprint=sprint,
                    # Scrum Master is self-assigned again each sprint.
                    role=TeamMembership.Role.DEVELOPER,
                )
                for user in members
            ])
            # A team with a default refined capacity starts with it; the
            # others use the calculated one. Only teams with members can
            # have a refined capacity.
            TeamSprintCapacity.objects.bulk_create([
                TeamSprintCapacity(
                    team=team,
                    sprint=sprint,
                    refined_points=team.default_refined_points,
                )
                for team in teams.filter(
                    default_refined_points__isnull=False,
                    default_members__in=members,
                ).distinct()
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
