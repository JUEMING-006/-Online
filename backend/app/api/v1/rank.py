"""Ranking API routes - 时间衰减与活跃度加权算法。"""

import math
from typing import Dict
from datetime import datetime, timedelta
from fastapi import APIRouter, Depends, Query

from .auth import get_current_user
from ...models.user import User
from ...db import users_col

router = APIRouter()

# ============================================================
# 排行类型到属性字段的映射
# ============================================================
RANK_FIELD_MAP = {
    "academic": "academic",
    "social": "social",
    "energy": "energy",
    "wealth": "wealth",
    "deviation": "deviation",
    "emotion": "emotion",
    "redemption": "deviation",  # 救赎榜用航向偏离的绝对值改善
    "meta": "meta",  # 综合排行
}

# 默认属性值（与 models.user.Attributes 默认值保持一致）
DEFAULT_ATTRIBUTES = {
    "academic": 50.0,
    "social": 50.0,
    "energy": 70.0,
    "wealth": 50.0,
    "deviation": 0.0,
    "emotion": 50.0,
}

# ============================================================
# 缓存与快照
# ============================================================
_rank_cache: dict = {}  # key: "{rank_type}_{period}", value: {"data": [...], "expires_at": datetime}
CACHE_TTL = 300  # 5分钟

_rank_snapshots: dict = {}  # key: "{rank_type}_{period}", value: {username: rank}


def _get_cached_ranking(rank_type: str, period: str):
    """获取缓存的排名数据，过期则返回 None。"""
    key = f"{rank_type}_{period}"
    cached = _rank_cache.get(key)
    if cached and datetime.utcnow() < cached["expires_at"]:
        return cached["data"]
    return None


def _set_cache(rank_type: str, period: str, data: list):
    """设置排名缓存。"""
    key = f"{rank_type}_{period}"
    _rank_cache[key] = {"data": data, "expires_at": datetime.utcnow() + timedelta(seconds=CACHE_TTL)}


# ============================================================
# 核心算法函数
# ============================================================

def _calculate_decay(last_active: datetime, half_life_days: int = 7) -> float:
    """指数衰减，半衰期为 half_life_days 天。"""
    days_inactive = (datetime.utcnow() - last_active).total_seconds() / 86400
    if days_inactive < 0:
        days_inactive = 0
    return math.pow(0.5, days_inactive / half_life_days)


def _calculate_activity_score(user_data: dict) -> float:
    """基于推演次数、复盘次数、登录频率计算活跃度(0-10)。"""
    sim_count = user_data.get("simulation_count", 0)
    review_count = user_data.get("review_count", 0)
    login_count = user_data.get("login_count", 0)

    # 归一化到0-10范围
    sim_score = min(sim_count / 10, 1.0) * 4  # 最多4分
    review_score = min(review_count / 5, 1.0) * 3  # 最多3分
    login_score = min(login_count / 14, 1.0) * 3  # 最多3分（两周14次）

    return round(sim_score + review_score + login_score, 2)


def _get_user_score(user_data: Dict, field: str) -> float:
    """从用户数据中提取指定属性字段的分数，缺失时返回默认值。"""
    attrs = user_data.get("attributes") or {}
    if field in attrs and attrs[field] is not None:
        try:
            return float(attrs[field])
        except (TypeError, ValueError):
            return DEFAULT_ATTRIBUTES.get(field, 0.0)
    return DEFAULT_ATTRIBUTES.get(field, 0.0)


def _calculate_weighted_score(user_data: dict, rank_type: str) -> float:
    """计算带衰减和活跃度的加权分数。"""
    attributes = user_data.get("attributes") or {}

    if rank_type == "meta":
        # 综合排行
        meta_weights = {"academic": 0.40, "social": 0.20, "energy": 0.15, "emotion": 0.15}
        base_score = 0.0
        for k, v in meta_weights.items():
            attr_val = attributes.get(k)
            if attr_val is not None:
                try:
                    base_score += float(attr_val) * v
                except (TypeError, ValueError):
                    base_score += DEFAULT_ATTRIBUTES.get(k, 0.0) * v
            else:
                base_score += DEFAULT_ATTRIBUTES.get(k, 0.0) * v
        # 活跃度占10%
        activity = _calculate_activity_score(user_data) * 0.10 * 10
        base_score += activity
    else:
        field = RANK_FIELD_MAP.get(rank_type, rank_type)
        base_score = _get_user_score(user_data, field)

    # 时间衰减
    last_active = user_data.get("last_login_at")
    if last_active:
        if isinstance(last_active, str):
            try:
                last_active = datetime.fromisoformat(last_active)
            except (ValueError, TypeError):
                last_active = None
        if last_active:
            decay = _calculate_decay(last_active)
        else:
            decay = 0.5
    else:
        decay = 0.5  # 从未活跃的用户给予50%权重

    return round(base_score * decay, 4)


def _get_nickname(user_data: Dict, username: str) -> str:
    """优先使用 profile 中的昵称，缺省时回退到 username。"""
    nickname = user_data.get("nickname")
    if nickname:
        return nickname
    profile = user_data.get("profile") or {}
    return profile.get("nickname") or username


def _compute_rank_change(rank_type: str, period: str, current_rankings: list) -> list:
    """计算 rank_change 并更新快照。"""
    key = f"{rank_type}_{period}"
    prev_snapshot = _rank_snapshots.get(key, {})

    # 计算变化
    for entry in current_rankings:
        uname = entry["user_id"]
        if uname in prev_snapshot:
            # rank_change = 旧排名 - 新排名（正数表示上升）
            entry["rank_change"] = prev_snapshot[uname] - entry["rank"]
        else:
            entry["rank_change"] = 0

    # 更新快照
    new_snapshot = {entry["user_id"]: entry["rank"] for entry in current_rankings}
    _rank_snapshots[key] = new_snapshot

    return current_rankings


# ============================================================
# API 端点
# ============================================================

@router.get("/{rank_type}")
async def get_ranking(
    rank_type: str,
    period: str = Query("weekly", pattern="^(weekly|monthly|all_time)$"),
    limit: int = Query(50, le=100),
    current_user: User = Depends(get_current_user),
) -> Dict:
    """获取指定类型的排行榜（时间衰减 + 活跃度加权算法）。"""

    # 检查缓存
    cached = _get_cached_ranking(rank_type, period)
    if cached:
        # 从缓存中返回，但需要更新 is_current_user 标记
        rankings = []
        for entry in cached[:limit]:
            rankings.append({
                **entry,
                "is_current_user": entry["user_id"] == current_user.username,
            })
        return {
            "type": rank_type,
            "period": period,
            "updated_at": datetime.now().isoformat(),
            "rankings": rankings,
            "total": len(cached),
            "data_source": "cached",
        }

    # 从 MongoDB 中获取所有用户并计算加权分数
    users_with_scores = []
    async for user_data in users_col.find():
        username = user_data.get("username", str(user_data.get("_id", "")))
        weighted_score = _calculate_weighted_score(user_data, rank_type)
        activity_score = _calculate_activity_score(user_data)
        last_login = user_data.get("last_login_at")

        users_with_scores.append({
            "username": username,
            "nickname": _get_nickname(user_data, username),
            "score": weighted_score,
            "avatar": user_data.get("avatar", ""),
            "activity_score": activity_score,
            "last_login_at": last_login,
        })

    # 排序：分数降序 -> 最近活跃优先 -> username 字典序兜底
    def sort_key(item):
        score = item["score"]
        # last_login_at 转为时间戳用于排序
        last_login = item.get("last_login_at")
        if last_login:
            if isinstance(last_login, str):
                try:
                    last_login = datetime.fromisoformat(last_login)
                except (ValueError, TypeError):
                    last_login = datetime.min
            ts = last_login.timestamp()
        else:
            ts = 0
        # username 字典序（反转用于降序排列中）
        return (-score, -ts, item["username"])

    users_with_scores.sort(key=sort_key)

    # 添加排名
    rankings = []
    for i, user in enumerate(users_with_scores):
        rankings.append({
            "rank": i + 1,
            "user_id": user["username"],
            "username": user["nickname"],
            "score": round(user["score"], 1),
            "avatar": user["avatar"],
            "is_current_user": user["username"] == current_user.username,
            "rank_change": 0,
            "activity_score": user["activity_score"],
        })

    # 计算 rank_change
    rankings = _compute_rank_change(rank_type, period, rankings)

    # 设置缓存（缓存全量数据，不含 is_current_user）
    cache_data = []
    for entry in rankings:
        cache_data.append({
            **entry,
            "is_current_user": False,  # 缓存中不标记特定用户
        })
    _set_cache(rank_type, period, cache_data)

    data_source = "live" if len(rankings) >= 1 else "empty"
    return {
        "type": rank_type,
        "period": period,
        "updated_at": datetime.now().isoformat(),
        "rankings": rankings[:limit],
        "total": len(users_with_scores),
        "data_source": data_source,
    }


@router.get("/me/{rank_type}")
async def get_my_rank(
    rank_type: str,
    period: str = Query("weekly", pattern="^(weekly|monthly|all_time)$"),
    current_user: User = Depends(get_current_user),
) -> Dict:
    """获取当前用户在指定排行榜中的位次。"""

    # 获取所有用户分数并排序
    all_scores = []
    async for user_data in users_col.find():
        username = user_data.get("username", str(user_data.get("_id", "")))
        weighted_score = _calculate_weighted_score(user_data, rank_type)
        last_login = user_data.get("last_login_at")
        all_scores.append({
            "username": username,
            "score": weighted_score,
            "last_login_at": last_login,
        })

    # 排序：分数降序 -> 最近活跃优先 -> username 字典序兜底
    def sort_key(item):
        score = item["score"]
        last_login = item.get("last_login_at")
        if last_login:
            if isinstance(last_login, str):
                try:
                    last_login = datetime.fromisoformat(last_login)
                except (ValueError, TypeError):
                    last_login = datetime.min
            ts = last_login.timestamp()
        else:
            ts = 0
        return (-score, -ts, item["username"])

    all_scores.sort(key=sort_key)

    # 找到当前用户位置
    my_rank = 0
    my_score = 0.0
    for i, item in enumerate(all_scores):
        if item["username"] == current_user.username:
            my_rank = i + 1
            my_score = item["score"]
            break

    total = len(all_scores)
    percentile = round((1 - my_rank / total) * 100, 1) if total > 0 and my_rank > 0 else 0

    # 从快照获取 rank_change
    key = f"{rank_type}_{period}"
    prev_snapshot = _rank_snapshots.get(key, {})
    prev_rank = prev_snapshot.get(current_user.username)
    rank_change = (prev_rank - my_rank) if prev_rank is not None else 0

    return {
        "type": rank_type,
        "period": period,
        "user_id": current_user.username,
        "rank": my_rank,
        "score": round(my_score, 1),
        "total": total,
        "percentile": percentile,
        "rank_change": rank_change,
        "change": rank_change,  # 兼容旧字段
    }
