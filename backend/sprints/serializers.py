from django.utils import timezone
from rest_framework import serializers

from .models import Sprint


class SprintSerializer(serializers.ModelSerializer):
    status = serializers.SerializerMethodField()
    unfinished_count = serializers.SerializerMethodField()

    class Meta:
        model = Sprint
        fields = ["id", "name", "start_date", "end_date", "goal", "status", "unfinished_count"]
        read_only_fields = ["id"]

    def get_unfinished_count(self, sprint):
        """How many tickets were not done when the sprint ended and moved on."""
        return sprint.history.count()
    
    def get_status(self, sprint):
        """Calculated from the dates, never stored: Planning, Active or Finished."""
        today = timezone.localdate()
        if today < sprint.start_date:
            return "Planning"
        if today > sprint.end_date:
            return "Finished"
        return "Active"

    def validate(self, attrs):
        start_date = attrs.get("start_date", getattr(self.instance, "start_date", None))
        end_date = attrs.get("end_date", getattr(self.instance, "end_date", None))
        if start_date is not None and end_date is not None and end_date < start_date:
            raise serializers.ValidationError(
                {"end_date": "The end date must be on or after the start date."}
            )

        today = timezone.localdate()
        # A sprint can't start in the past (SPR-1): checked for a new sprint
        # and when the start date of a sprint is changed.
        start_changed = self.instance is None or start_date != self.instance.start_date
        if start_date is not None and start_changed and start_date < today:
            raise serializers.ValidationError(
                {"start_date": "The start date can't be in the past."}
            )

        if self.instance is not None:
            if self.instance.end_date < today:
                raise serializers.ValidationError(
                    {"detail": "Past sprints cannot be edited."}
                )
            if self.instance.start_date <= today <= self.instance.end_date:
                if "start_date" in attrs and start_date != self.instance.start_date:
                    raise serializers.ValidationError(
                        {"start_date": "The current sprint start date cannot be changed."}
                    )
                if end_date is not None and end_date < today:
                    raise serializers.ValidationError(
                        {"end_date": "The current sprint cannot end before today."}
                    )

        if start_date is not None and end_date is not None:
            overlapping_sprints = Sprint.objects.filter(
                start_date__lte=end_date,
                end_date__gte=start_date,
            )
            if self.instance is not None:
                overlapping_sprints = overlapping_sprints.exclude(pk=self.instance.pk)
            if overlapping_sprints.exists():
                raise serializers.ValidationError(
                    {"start_date": "Sprint dates cannot overlap another sprint."}
                )
        return attrs
