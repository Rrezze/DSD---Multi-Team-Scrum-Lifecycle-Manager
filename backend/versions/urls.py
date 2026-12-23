from django.urls import path

from .views import VersionDetailView, VersionListCreateView

urlpatterns = [
    path("versions/", VersionListCreateView.as_view(), name="version-list"),
    path("versions/<int:pk>/", VersionDetailView.as_view(), name="version-detail"),
]
