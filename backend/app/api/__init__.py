"""API routes."""

from .v1 import auth, users, schedules, simulate, reviews, wisdom, rank, feedback

__all__ = ["auth", "users", "schedules", "simulate", "reviews", "wisdom", "rank", "feedback"]