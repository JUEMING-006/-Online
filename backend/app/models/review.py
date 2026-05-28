"""Review data model."""

from datetime import datetime
from typing import Optional, List, Dict
from pydantic import BaseModel, Field


class Reality(BaseModel):
    """User's real experience after simulation."""
    brief_description: str = ""
    actual_attributes_change: Dict[str, float] = {}
    deviation_level: str = "close"  # close, partial, different
    corrected_ai: bool = False
    correction_notes: str = ""
    emotion_tag: str = "就这"  # 惊喜, 就这, 后悔, 离谱
    attribution_tags: List[str] = []
    course_correction: float = Field(ge=1, le=10, default=5)


class Review(BaseModel):
    """Review model."""
    id: Optional[str] = Field(None, alias="_id")
    user_id: str
    simulation_id: str
    reality: Reality = Field(default_factory=Reality)
    created_at: datetime = Field(default_factory=datetime.utcnow)


class ReviewCreate(BaseModel):
    """Schema for creating review."""
    simulation_id: str
    reality: Reality