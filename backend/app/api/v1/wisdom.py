"""Wisdom (群体智慧) API routes.

基于 MongoDB (simulations_col / reviews_col) 的真实聚合实现。
当样本不足时返回 data_source='insufficient' 标记，避免误导前端展示。
"""

from typing import Dict
from fastapi import APIRouter, Depends

from .auth import get_current_user
from ...models.user import User
from ...db import simulations_col, reviews_col

router = APIRouter()


# ---------- 聚合工具函数 ----------

def _is_regret_review(review_data: Dict) -> bool:
    """根据复盘的 reality 字段判断是否为'后悔'反馈。

    判定规则：
    - emotion_tag 中包含 '后悔' / 'regret' 关键词
    - 或 deviation_level 为 'high'（与预期严重偏离）
    """
    reality = review_data.get("reality", {}) or {}
    emotion_tag = (reality.get("emotion_tag") or "").lower()
    deviation_level = (reality.get("deviation_level") or "").lower()

    if "regret" in emotion_tag or "后悔" in emotion_tag:
        return True
    if deviation_level == "high":
        return True
    return False


async def _aggregate_choice_stats(sim_filter: Dict = None) -> Dict:
    """聚合 simulations_col 中各 selected_option 的总数 / 后悔数。

    sim_filter: MongoDB query filter dict，用于按场景过滤。
    返回 {choice_text: {"total": N, "regret_count": M}}
    """
    query = sim_filter or {}
    choice_stats: Dict[str, Dict[str, int]] = {}

    valid_sim_ids = set()
    cursor = simulations_col.find(query)
    async for sim_data in cursor:
        sim_id = sim_data.get("_id", "")
        choice = sim_data.get("selected_option") or "未知选择"
        if choice not in choice_stats:
            choice_stats[choice] = {"total": 0, "regret_count": 0}
        choice_stats[choice]["total"] += 1
        valid_sim_ids.add(sim_id)

    if not valid_sim_ids:
        return choice_stats

    # 查找关联的复盘记录
    review_cursor = reviews_col.find({"simulation_id": {"$in": list(valid_sim_ids)}})
    async for review_data in review_cursor:
        sim_id = review_data.get("simulation_id", "")
        if sim_id not in valid_sim_ids:
            continue
        # 查找对应 simulation 的 selected_option
        sim_doc = await simulations_col.find_one({"_id": sim_id})
        if not sim_doc:
            continue
        choice = sim_doc.get("selected_option") or "未知选择"
        if choice in choice_stats and _is_regret_review(review_data):
            choice_stats[choice]["regret_count"] += 1

    return choice_stats


def _build_choice_payload(choice_stats: Dict) -> Dict:
    """将 choice_stats 转为标准响应结构。"""
    total = sum(v["total"] for v in choice_stats.values())
    choices = []
    for choice, data in choice_stats.items():
        regret_rate = data["regret_count"] / data["total"] if data["total"] > 0 else 0
        selection_rate = data["total"] / total if total > 0 else 0
        choices.append({
            "choice": choice,
            "total_selections": data["total"],
            "selection_rate": round(selection_rate, 3),
            "percentage": round(selection_rate * 100, 1),
            "regret_rate": round(regret_rate, 3),
            "regret_reasons": {},  # 暂无原因细分数据
        })
    choices.sort(key=lambda x: x["total_selections"], reverse=True)
    return {
        "total_simulations": total,
        "choices": choices,
    }


# ---------- API 接口 ----------

@router.get("/global/{simulation_id}")
async def get_global_wisdom(
    simulation_id: str,
    current_user: User = Depends(get_current_user)
) -> Dict:
    """获取与某次推演同场景下的群体选择/后悔聚合数据。

    若样本不足，返回 data_source='insufficient'。
    """
    target_sim = await simulations_col.find_one({"_id": simulation_id})
    scene_tag = target_sim.get("scenario") if target_sim else simulation_id

    # 仅聚合同场景的推演
    sim_filter = {"scenario": scene_tag} if scene_tag else {}
    choice_stats = await _aggregate_choice_stats(sim_filter=sim_filter)

    if not choice_stats:
        return {
            "scene_tag": scene_tag or "unknown",
            "total_simulations": 0,
            "choices": [],
            "data_source": "insufficient",
            "message": "暂无同场景推演数据，随着用户使用将逐步丰富",
        }

    payload = _build_choice_payload(choice_stats)
    return {
        "scene_tag": scene_tag or "unknown",
        "total_simulations": payload["total_simulations"],
        "choices": payload["choices"],
        "data_source": "real",
    }


@router.get("/global")
async def get_global_stats(
    current_user: User = Depends(get_current_user)
) -> Dict:
    """全局选择聚合（不限场景），用于群体智慧总览。

    返回同时包含 `choices`（前端 WisdomBoard 期望字段）与 `stats`（兼容旧调用）。
    """
    total_count = await simulations_col.count_documents({})
    if total_count == 0:
        return {
            "choices": [],
            "stats": [],
            "total_simulations": 0,
            "data_source": "insufficient",
            "message": "暂无推演数据，随着用户使用将逐步丰富",
        }

    choice_stats = await _aggregate_choice_stats()
    total_simulations = sum(v["total"] for v in choice_stats.values())

    stats = []
    choices = []
    for choice, data in choice_stats.items():
        regret_rate = data["regret_count"] / data["total"] if data["total"] > 0 else 0
        selection_rate = data["total"] / total_simulations if total_simulations > 0 else 0
        percentage = selection_rate * 100
        stats.append({
            "choice": choice,
            "total": data["total"],
            "percentage": round(percentage, 1),
            "regret_rate": round(regret_rate, 3),
        })
        choices.append({
            "choice": choice,
            "total_selections": data["total"],
            "selection_rate": round(selection_rate, 3),
            "percentage": round(percentage, 1),
            "regret_rate": round(regret_rate, 3),
            "regret_reasons": {},
        })

    stats.sort(key=lambda x: x["total"], reverse=True)
    choices.sort(key=lambda x: x["total_selections"], reverse=True)

    return {
        "choices": choices,
        "stats": stats,
        "total_simulations": total_simulations,
        "data_source": "real",
    }


@router.get("/scene/{scene_tag}")
async def get_scene_wisdom(
    scene_tag: str,
    current_user: User = Depends(get_current_user)
) -> Dict:
    """获取指定场景下的选择聚合数据。"""
    sim_filter = {"scenario": scene_tag}
    choice_stats = await _aggregate_choice_stats(sim_filter=sim_filter)

    if not choice_stats:
        return {
            "scene_tag": scene_tag,
            "choices": [],
            "total_simulations": 0,
            "data_source": "insufficient",
            "message": "暂无该场景数据",
        }

    payload = _build_choice_payload(choice_stats)
    return {
        "scene_tag": scene_tag,
        "total_simulations": payload["total_simulations"],
        "choices": payload["choices"],
        "data_source": "real",
    }


async def _intervention_summary() -> Dict:
    """统计预后悔干预的成功率。

    使用 simulations_col 中的 pre_regret_intervened 字段作为干预标记。
    成功定义：干预后该用户最终对应复盘未表达后悔。
    若无对应复盘则视为未确认（不计入成功）。
    """
    total_interventions = 0
    successful_interventions = 0

    # 查找所有被干预的推演
    intervened_cursor = simulations_col.find({
        "$or": [
            {"pre_regret_intervened": True},
            {"was_warned": True},
        ]
    })

    intervened_sim_ids = []
    sim_map: Dict[str, Dict] = {}
    async for sim_data in intervened_cursor:
        sim_id = sim_data.get("_id", "")
        sim_map[sim_id] = sim_data
        intervened_sim_ids.append(sim_id)
        total_interventions += 1

    if not intervened_sim_ids:
        return {
            "total_interventions": 0,
            "successful_interventions": 0,
            "success_rate": 0,
            "data_source": "insufficient",
        }

    # 反向索引：simulation_id -> reviews
    sim_reviews: Dict[str, list] = {}
    review_cursor = reviews_col.find({"simulation_id": {"$in": intervened_sim_ids}})
    async for review_data in review_cursor:
        sid = review_data.get("simulation_id")
        if sid:
            sim_reviews.setdefault(sid, []).append(review_data)

    for sim_id, sim_data in sim_map.items():
        # 判定干预成功：
        # 1) 用户改变了选择 (changed_mind)
        # 2) 或对应复盘未表达后悔
        if sim_data.get("changed_mind"):
            successful_interventions += 1
            continue

        related_reviews = sim_reviews.get(sim_id, [])
        if related_reviews and not any(_is_regret_review(r) for r in related_reviews):
            successful_interventions += 1

    success_rate = (
        successful_interventions / total_interventions
        if total_interventions > 0 else 0
    )
    return {
        "total_interventions": total_interventions,
        "successful_interventions": successful_interventions,
        "success_rate": round(success_rate, 3),
        "data_source": "real" if total_interventions > 0 else "insufficient",
    }


@router.get("/intervention_success")
async def get_intervention_success_rate(
    current_user: User = Depends(get_current_user)
) -> Dict:
    """获取预后悔干预成功率（前端调用路径，下划线形式）。"""
    return await _intervention_summary()


@router.get("/intervention-success")
async def get_intervention_success(
    current_user: User = Depends(get_current_user)
) -> Dict:
    """获取预后悔干预成功率（连字符别名，兼容任务描述）。"""
    return await _intervention_summary()


@router.get("/intervention_analytics")
async def get_intervention_analytics(
    days: int = 30,
    current_user: User = Depends(get_current_user),
):
    """Get intervention effectiveness analytics."""
    user_id = current_user.username

    # 统计该用户的干预数据
    total_interventions = 0
    user_changed_mind = 0
    user_ignored = 0
    user_accepted = 0
    regret_after_ignore = 0

    sim_cursor = simulations_col.find({
        "user_id": user_id,
        "intervention_shown": True,
    })
    sim_ids_ignored = []

    async for sim_data in sim_cursor:
        sim_id = sim_data.get("_id", "")
        total_interventions += 1
        response = sim_data.get("intervention_response")

        if response == "changed_mind":
            user_changed_mind += 1
        elif response == "ignored":
            user_ignored += 1
            sim_ids_ignored.append(sim_id)
        elif response == "accepted":
            user_accepted += 1

    # 检查被忽略的干预中有多少最终后悔
    if sim_ids_ignored:
        review_cursor = reviews_col.find({"simulation_id": {"$in": sim_ids_ignored}})
        async for review_data in review_cursor:
            emotion = review_data.get("reality", {}).get("emotion_tag", "")
            if emotion in ["后悔", "离谱"]:
                regret_after_ignore += 1

    # 计算有效干预率
    conversion_rate = 0.0
    if total_interventions > 0:
        # 有效 = 改变主意 + 接受但不后悔
        effective = user_changed_mind + user_accepted
        conversion_rate = round(effective / total_interventions, 3)

    return {
        "total_interventions": total_interventions,
        "user_changed_mind": user_changed_mind,
        "user_accepted": user_accepted,
        "user_ignored": user_ignored,
        "regret_after_ignore": regret_after_ignore,
        "conversion_rate": conversion_rate,
        "message": f"共触发{total_interventions}次干预" if total_interventions > 0 else "暂无干预数据",
    }
