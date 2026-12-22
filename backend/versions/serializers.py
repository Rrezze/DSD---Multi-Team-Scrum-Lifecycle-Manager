from django.db.models import Q
from rest_framework import serializers

from .models import Version


class VersionSerializer(serializers.ModelSerializer):
    is_current = serializers.BooleanField(required=False)
    version_string = serializers.CharField(
        required=False,
        allow_null=True,
        allow_blank=False,
        max_length=16,
    )

    class Meta:
        model = Version
        fields = [
            "id",
            "version_string",
            "name",
            "is_current",
            "is_default",
            "start_date",
            "end_date",
            "created_at",
        ]
        read_only_fields = ["id", "created_at", "is_default"]

    def validate_version_string(self, value):
        if value is None:
            return None
        value = value.strip()
        if not value:
            raise serializers.ValidationError("This field may not be blank.")
        versions = Version.objects.filter(version_string=value)
        if self.instance is not None:
            versions = versions.exclude(pk=self.instance.pk)
        if versions.exists():
            raise serializers.ValidationError("A version with this string already exists.")
        return value

    def validate_name(self, value):
        return value.strip()

    def validate(self, attrs):
        version = self.instance
        start_date = attrs.get("start_date", version.start_date if version else None)
        end_date = attrs.get("end_date", version.end_date if version else None)

        if start_date is None:
            return attrs
        if end_date is not None and end_date < start_date:
            raise serializers.ValidationError(
                {"end_date": "The end date must be on or after the start date."}
            )

        # Half-open ranges permit a shared end/start date but reject wider overlaps.
        if end_date is None or start_date < end_date:
            overlapping = Version.objects.all()
            if version is not None:
                overlapping = overlapping.exclude(pk=version.pk)
            if end_date is not None:
                overlapping = overlapping.filter(start_date__lt=end_date)
            overlapping = overlapping.filter(
                Q(end_date__isnull=True) | Q(end_date__gt=start_date)
            )
            if overlapping.exists():
                raise serializers.ValidationError(
                    {"start_date": "This version overlaps another beyond a shared boundary."}
                )

        return attrs
