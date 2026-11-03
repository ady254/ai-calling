"""
Rate limiting configuration using SlowAPI.

Applies per-IP rate limits to protect against brute-force and abuse.
Auth endpoints get stricter limits than general API endpoints.
"""
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.util import get_remote_address
from slowapi.errors import RateLimitExceeded

from app.core.config import settings

# Create the limiter instance keyed by client IP, backed by Redis so rate
# limit counts are shared across all worker processes / replicas.
#
# Socket keepalive and health_check_interval prevent "Connection closed by server"
# errors caused by idle connection termination in Redis/Upstash/firewalls.
# in_memory_fallback_enabled ensures the API degrades gracefully instead of crashing
# if Redis becomes temporarily unreachable.
limiter = Limiter(
    key_func=get_remote_address,
    storage_uri=settings.REDIS_URL,
    storage_options={
        "socket_keepalive": True,
        "health_check_interval": 30,
        "retry_on_timeout": True,
        "socket_connect_timeout": 5,
    },
    in_memory_fallback_enabled=True,
)
