"""Ranking data model."""

from datetime import datetime
from typing import Optional, List
from pydantic import BaseModel, Field


class RankEntry(BaseModel):
    """Single entry in ranking."""
    rank: int
    username: str
    nickname: str
    score: float
    avatar: str = ""
    is_current_user: bool = False
    rank_change: int = 0  # 正数=上升, 负数=下降
    activity_score: float = 0.0  # 活跃度分


class RankConfig(BaseModel):
    """排行算法配置"""
    decay_half_life_days: int = 7  # 半衰期天数
    activity_weight: float = 0.1  # 活跃度占比
    cache_ttl_seconds: int = 300  # 缓存有效期5分钟

    # meta-score 权重
    meta_weights: dict = {
        "academic": 0.40,
        "social": 0.20,
        "energy": 0.15,
        "emotion": 0.15,
        "activity": 0.10
    }


class Ranking(BaseModel):
    """Ranking model."""
    id: Optional[str] = Field(None, alias="_id")
    type: str = "academic"  # academic, social, stable, deviated, review_count, intervention, redemption, meta
    period: str = "weekly"  # weekly, monthly, all_time
    data: List[RankEntry] = []
    updated_at: datetime = Field(default_factory=datetime.utcnow)