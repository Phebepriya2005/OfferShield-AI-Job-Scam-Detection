from django.http import JsonResponse
from django.views.decorators.http import require_safe


@require_safe
def health(request):
    """Used by the hosting platform to check that the server is running.

    It deliberately does not touch the database, so it answers quickly even
    when the database is asleep.
    """
    return JsonResponse({"status": "ok"})