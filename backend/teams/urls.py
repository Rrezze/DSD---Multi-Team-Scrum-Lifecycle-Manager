from django.urls import path

from .views import (
    TeamAvailabilityView,
    TeamCapacityView,
    AddTeamToSprintView,
    TeamDetailView,
    TeamListCreateView,
    TeamMembershipDetailView,
    TeamMembershipListCreateView,
    TeamRefinedCapacityView,
    TeamRunningView,
)

urlpatterns = [
    path("teams/", TeamListCreateView.as_view(), name="team-list"),
    path("teams/capacity/", TeamCapacityView.as_view(), name="team-capacity"),
    path("teams/availability/", TeamAvailabilityView.as_view(), name="team-availability"),
    path("teams/running/", TeamRunningView.as_view(), name="team-running"),
    path("teams/<int:pk>/", TeamDetailView.as_view(), name="team-detail"),
    path("memberships/", TeamMembershipListCreateView.as_view(), name="membership-list"),
    path("memberships/<int:pk>/", TeamMembershipDetailView.as_view(),
         name="membership-detail"),
    path("teams/<int:pk>/capacity/", TeamRefinedCapacityView.as_view(),
         name="team-refined-capacity"),
    path("teams/<int:pk>/sprints/", AddTeamToSprintView.as_view(),
         name="team-add-to-sprint"),
]