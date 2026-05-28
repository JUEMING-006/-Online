"""Feedback API routes."""

from typing import List, Optional
from datetime import datetime
from pydantic import BaseModel
from fastapi import APIRouter, Depends

from .auth import get_current_user
from ...models.user import User
from ...db import feedback_col

router = APIRouter()


class ReactionFeedback(BaseModel):
    """Feedback for instinctive reactions."""
    simulation_id: str
    emotion_tag: str  # 惊喜, 就这, 后悔, 离谱
    intensity: float = 0.5  # 0-1


class CorrectionFeedback(BaseModel):
    """Feedback for AI corrections."""
    simulation_id: str
    corrected_spans: List[str]  # Text spans that were wrong
    correction_notes: Optional[str] = None


@router.post("/reaction")
async def submit_reaction(
    feedback: ReactionFeedback,
    current_user: User = Depends(get_current_user)
):
    """Submit instinctive reaction to simulation result."""
    user_id = current_user.username
    record = {
        "user_id": user_id,
        "simulation_id": feedback.simulation_id,
        "emotion_tag": feedback.emotion_tag,
        "intensity": feedback.intensity,
        "timestamp": datetime.utcnow().isoformat()
    }

    await feedback_col.insert_one(record)

    return {
        "message": "本能反应记录成功",
        "feedback_id": record["timestamp"]
    }


@router.post("/correction")
async def submit_correction(
    feedback: CorrectionFeedback,
    current_user: User = Depends(get_current_user)
):
    """Submit correction for AI hallucination/errors."""
    user_id = current_user.username
    record = {
        "user_id": user_id,
        "simulation_id": feedback.simulation_id,
        "corrected_spans": feedback.corrected_spans,
        "correction_notes": feedback.correction_notes,
        "timestamp": datetime.utcnow().isoformat()
    }

    await feedback_col.insert_one(record)

    return {
        "message": "纠错记录成功",
        "feedback_id": record["timestamp"],
        "impact": "感谢纠错，这将帮助系统改进预测精度"
    }


@router.get("/history")
async def get_feedback_history(
    limit: int = 20,
    current_user: User = Depends(get_current_user)
):
    """Get user's feedback history."""
    user_id = current_user.username
    cursor = feedback_col.find({"user_id": user_id}).sort("timestamp", -1).limit(limit)
    user_feedback = await cursor.to_list(length=limit)
    # 清理 _id 字段
    for f in user_feedback:
        f.pop("_id", None)
    total = await feedback_col.count_documents({"user_id": user_id})

    return {
        "feedback": user_feedback,
        "total": total
    }