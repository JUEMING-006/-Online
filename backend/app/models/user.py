"""User data model."""

from datetime import datetime
from typing import Optional, List
from pydantic import BaseModel, Field


class RegretRecord(BaseModel):
    """Record of regret for a specific choice."""
    scene_tag: str
    choice: str
    regret_level: float = Field(ge=0, le=1)
    timestamp: datetime = Field(default_factory=datetime.utcnow)


class PersonalModel(BaseModel):
    """Personal meta-learning weights and patterns."""
    regret_history: List[RegretRecord] = []
    behavior_patterns: dict = {}
    cold_start_migrated: bool = False


class Attributes(BaseModel):
    """Six-dimensional attributes."""
    academic: float = 50.0
    social: float = 50.0
    energy: float = 70.0
    wealth: float = 50.0
    deviation: float = 0.0  # 航向值
    emotion: float = 50.0


class Profile(BaseModel):
    """User profile."""
    grade: Optional[str] = None  # 大一～大四
    major: Optional[str] = None
    mbti: Optional[str] = None
    life_goal: Optional[str] = None
    phase: str = "萌新"  # 萌新/卷王/路口/悬停


class User(BaseModel):
    """User model."""
    id: Optional[str] = Field(None, alias="_id")
    username: str
    password_hash: str = ""
    role: str = "user"  # "user" | "admin"
    status: str = "active"  # "active" | "blacklisted"
    is_observed: bool = False
    last_login_at: Optional[datetime] = None
    login_location: Optional[str] = None
    profile: Profile = Field(default_factory=Profile)
    attributes: Attributes = Field(default_factory=Attributes)
    personal_model: PersonalModel = Field(default_factory=PersonalModel)
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

    class Config:
        populate_by_name = True


class UserCreate(BaseModel):
    """Schema for user registration."""
    username: str
    password: str


class UserLogin(BaseModel):
    """Schema for user login."""
    username: str
    password: str


class UserResponse(BaseModel):
    """User response schema."""
    id: str
    username: str
    role: str = "user"
    profile: Profile
    attributes: Attributes


class UserUpdate(BaseModel):
    """Schema for updating user profile."""
    profile: Optional[Profile] = None
    attributes: Optional[Attributes] = None