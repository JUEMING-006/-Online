"""Celery application instance for background tasks.

Provides a minimal Celery app wired to the Redis broker so that
`celery -A app.tasks worker` can start successfully even when no
business tasks are registered yet.
"""

import os

from celery import Celery


REDIS_HOST = os.getenv("REDIS_HOST", "localhost")
REDIS_PORT = os.getenv("REDIS_PORT", "6379")
REDIS_DB = os.getenv("REDIS_DB", "0")

BROKER_URL = os.getenv(
    "CELERY_BROKER_URL",
    f"redis://{REDIS_HOST}:{REDIS_PORT}/{REDIS_DB}",
)
RESULT_BACKEND = os.getenv(
    "CELERY_RESULT_BACKEND",
    f"redis://{REDIS_HOST}:{REDIS_PORT}/{REDIS_DB}",
)

celery_app = Celery(
    "earth_online",
    broker=BROKER_URL,
    backend=RESULT_BACKEND,
)

celery_app.conf.update(
    task_serializer="json",
    result_serializer="json",
    accept_content=["json"],
    timezone="Asia/Shanghai",
    enable_utc=True,
    task_track_started=True,
)


@celery_app.task(name="tasks.ping")
def ping() -> str:
    """Health-check task to verify worker is alive."""
    return "pong"


# 全局缓存（进程内）
RANKINGS_CACHE = {}
WISDOM_CACHE = {}


@celery_app.task(name='aggregate_rankings')
def aggregate_rankings():
    """每5分钟聚合排行榜数据"""
    from app.api.v1.auth import USERS_DB

    global RANKINGS_CACHE

    rank_types = ["academic", "social", "energy", "wealth", "emotion"]
    new_cache = {}

    for rank_type in rank_types:
        users_with_scores = []
        for username, user_data in USERS_DB.items():
            attrs = user_data.get("attributes", {})
            score = attrs.get(rank_type, 0)
            users_with_scores.append({
                "username": username,
                "nickname": user_data.get("nickname", username),
                "score": score
            })
        users_with_scores.sort(key=lambda x: x["score"], reverse=True)
        new_cache[rank_type] = users_with_scores[:50]

    RANKINGS_CACHE = new_cache
    return f"Rankings aggregated: {len(USERS_DB)} users"


@celery_app.task(name='aggregate_wisdom')
def aggregate_wisdom():
    """每5分钟聚合群体智慧数据"""
    from app.api.v1.simulate import SIMULATIONS_DB
    from app.api.v1.reviews import REVIEWS_DB

    global WISDOM_CACHE

    choice_stats = {}
    for sim_id, sim_data in SIMULATIONS_DB.items():
        choice = sim_data.get("choice", "unknown")
        if choice not in choice_stats:
            choice_stats[choice] = {"total": 0, "regret_count": 0}
        choice_stats[choice]["total"] += 1

    for review_id, review_data in REVIEWS_DB.items():
        sim_id = review_data.get("simulation_id", "")
        if sim_id in SIMULATIONS_DB:
            choice = SIMULATIONS_DB[sim_id].get("choice", "")
            if choice in choice_stats and review_data.get("reaction") in ["regret", "后悔"]:
                choice_stats[choice]["regret_count"] += 1

    WISDOM_CACHE = choice_stats
    return f"Wisdom aggregated: {len(SIMULATIONS_DB)} simulations"


celery_app.conf.beat_schedule = {
    'aggregate-rankings-every-5-min': {
        'task': 'aggregate_rankings',
        'schedule': 300.0,  # 每5分钟
    },
    'aggregate-wisdom-every-5-min': {
        'task': 'aggregate_wisdom',
        'schedule': 300.0,  # 每5分钟
    },
}
