"""API v1 routes."""

from .auth import router as auth_router
from .users import router as users_router
from .schedules import router as schedules_router
from .simulate import router as simulate_router
from .reviews import router as reviews_router
from .wisdom import router as wisdom_router
from .rank import router as rank_router
from .feedback import router as feedback_router
from .admin import router as admin_router

__all__ = [
    "auth_router",
    "users_router",
    "schedules_router",
    "simulate_router",
    "reviews_router",
    "wisdom_router",
    "rank_router",
    "feedback_router",
    "admin_router",
]