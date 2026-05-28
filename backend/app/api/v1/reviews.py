"""Review API routes."""

from datetime import datetime
from typing import List, Optional
from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel

from .auth import get_current_user
from ...models.review import Review, ReviewCreate, Reality
from ...models.user import User
from ...core.prediction_quality import PredictionQualityEngine
from ...db import reviews_col, simulations_col

router = APIRouter()

# 初始化推演质量诊断引擎
_prediction_engine = PredictionQualityEngine()


class ReviewSubmit(BaseModel):
    """Body schema for POST /reviews/{simulation_id}.

    Frontend sends `{ reality: {...} }` (simulation_id comes from URL path).
    """
    reality: Reality
    simulation_id: Optional[str] = None


@router.post("/{simulation_id}")
async def submit_review(
    simulation_id: str,
    review_data: ReviewSubmit,
    current_user: User = Depends(get_current_user)
):
    """Submit a review for a simulation."""
    user_id = current_user.username
    # Create review
    review = Review(
        user_id=user_id,
        simulation_id=simulation_id,
        reality=review_data.reality
    )

    review_id = f"review_{user_id}_{datetime.now().timestamp()}"
    doc = review.model_dump()
    doc["_id"] = review_id
    await reviews_col.insert_one(doc)

    # 触发推演质量诊断并更新缓存
    try:
        from .simulate import USER_DIAGNOSIS_CACHE
        # 从 MongoDB 查出当前用户的 simulations 和 reviews
        sim_docs = await simulations_col.find({"user_id": user_id}).to_list(length=500)
        sims_dict = {d["_id"]: d for d in sim_docs}
        rev_docs = await reviews_col.find({"user_id": user_id}).to_list(length=500)
        revs_dict = {d["_id"]: d for d in rev_docs}
        diagnosis = _prediction_engine.diagnose_bias(
            user_id=user_id,
            simulations_db=sims_dict,
            reviews_db=revs_dict,
        )
        if diagnosis.get("overall_accuracy") is not None:
            USER_DIAGNOSIS_CACHE[user_id] = diagnosis
    except Exception:
        pass  # 诊断失败不影响复盘提交

    # 获取诊断结果用于返回
    user_diagnosis = None
    try:
        from .simulate import USER_DIAGNOSIS_CACHE
        user_diagnosis = USER_DIAGNOSIS_CACHE.get(user_id)
    except Exception:
        pass

    return {
        "review_id": review_id,
        "message": "复盘提交成功",
        "insights": {
            "deviation_level": review_data.reality.deviation_level,
            "course_correction": review_data.reality.course_correction,
            "prediction_diagnosis": user_diagnosis,
        }
    }


@router.get("/history")
async def get_review_history(
    limit: int = 20,
    current_user: User = Depends(get_current_user)
):
    """Get user's review history (附带关联 simulation 的 scenario 信息)."""
    user_id = current_user.username
    user_reviews = []

    rev_docs = await reviews_col.find({"user_id": user_id}).to_list(length=500)
    for v in rev_docs:
        sim_id = v.get("simulation_id", "") or ""
        sim_doc = await simulations_col.find_one({"_id": sim_id}) if sim_id else None
        scenario = sim_doc.get("scenario", "未知场景") if sim_doc else "未知场景"
        user_reviews.append({
            "review_id": v["_id"],
            "simulation_id": sim_id,
            "scenario": scenario,
            "deviation_level": v.get("reality", {}).get("deviation_level"),
            "emotion_tag": v.get("reality", {}).get("emotion_tag"),
            "created_at": v.get("created_at"),
        })

    # Newest first
    user_reviews.sort(key=lambda r: r.get("created_at") or "", reverse=True)

    return {
        "reviews": user_reviews[:limit],
        "total": len(user_reviews)
    }


@router.get("/{review_id}")
async def get_review(
    review_id: str,
    current_user: User = Depends(get_current_user)
):
    """Get specific review."""
    user_id = current_user.username
    review_data = await reviews_col.find_one({"_id": review_id})
    if not review_data:
        raise HTTPException(status_code=404, detail="Review not found")

    if review_data.get("user_id") != user_id:
        raise HTTPException(status_code=403, detail="Access denied")

    review_data.pop("_id", None)
    return review_data