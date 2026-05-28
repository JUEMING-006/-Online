"""Schedule data model."""

from datetime import datetime, date
from typing import Optional, List
from pydantic import BaseModel, Field


class ParsedEvent(BaseModel):
    """A single parsed event from schedule."""
    title: str
    start_time: datetime
    end_time: datetime
    location: Optional[str] = None
    event_type: str = "free"  # class, meeting, exam, activity, free
    attributes_impact: dict = {}


class CoreConflict(BaseModel):
    """AI-identified conflict in schedule."""
    description: str
    options: List[str]  # Generated preset options
    priority: str = "medium"  # high / medium / low


class Schedule(BaseModel):
    """Schedule model."""
    id: Optional[str] = Field(None, alias="_id")
    user_id: str
    date: date
    source: str = "manual"  # ocr, manual, edu_system
    raw_content: str = ""
    parsed_events: List[ParsedEvent] = []
    core_conflicts: List[CoreConflict] = []
    created_at: datetime = Field(default_factory=datetime.utcnow)


class ScheduleCreate(BaseModel):
    """Schema for creating/updating schedule."""
    type: str = "text"
    date: str  # YYYY-MM-DD
    content: str


class ScheduleUpdate(BaseModel):
    """Schema for updating schedule."""
    parsed_events: Optional[List[ParsedEvent]] = None
    core_conflicts: Optional[List[CoreConflict]] = None