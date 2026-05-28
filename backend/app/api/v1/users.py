"""User API routes."""

from typing import Optional

from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel

from .auth import get_current_user
from ...models.user import User, UserResponse, UserUpdate
from ...db import users_col

router = APIRouter()


class ProfileUpdate(BaseModel):
    """Lightweight profile update schema (PUT /profile)."""
    nickname: Optional[str] = None
    grade: Optional[str] = None
    major: Optional[str] = None
    mbti: Optional[str] = None
    life_goal: Optional[str] = None
    phase: Optional[str] = None


@router.get("/me")
async def get_current_user_info(current_user: User = Depends(get_current_user)):
    """Get current user information and attributes.

    Reads directly from MongoDB so PUT /profile updates (including
    top-level `nickname`) are reflected immediately.
    """
    username = current_user.username
    user_data = await users_col.find_one({"username": username}) or {}

    if "_id" in user_data:
        user_data["_id"] = str(user_data["_id"])

    profile = user_data.get("profile") or current_user.profile.model_dump()
    if hasattr(profile, "model_dump"):
        profile = profile.model_dump()

    attributes = user_data.get("attributes") or current_user.attributes.model_dump()
    if hasattr(attributes, "model_dump"):
        attributes = attributes.model_dump()

    nickname = user_data.get("nickname") or username

    return {
        "id": username,
        "username": username,
        "nickname": nickname,
        "profile": profile,
        "attributes": attributes,
    }


@router.put("/profile")
async def update_profile(
    profile_data: ProfileUpdate,
    current_user: User = Depends(get_current_user),
):
    """Persist personal profile (nickname/grade/major/mbti/life_goal/phase).

    Updates MongoDB so that subsequent reads (and LLM prompts)
    can pick up the latest profile values.
    """
    username = current_user.username
    user_data = await users_col.find_one({"username": username})
    if not user_data:
        raise HTTPException(status_code=404, detail="User not found")

    profile = user_data.get("profile", {}) or {}

    # Only update non-None fields
    update_dict = profile_data.dict(exclude_none=True)

    # nickname is stored at top-level, not inside profile
    nickname = update_dict.pop("nickname", None)
    update_fields = {}
    if nickname:
        update_fields["nickname"] = nickname

    profile.update(update_dict)
    update_fields["profile"] = profile

    result = await users_col.update_one({"username": username}, {"$set": update_fields})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="用户不存在")

    return {
        "message": "个人信息更新成功",
        "profile": profile,
    }


@router.put("/me", response_model=UserResponse)
async def update_user_profile(
    update_data: UserUpdate,
    current_user: User = Depends(get_current_user)
):
    """Update user profile."""
    # Update profile if provided
    if update_data.profile:
        if update_data.profile.grade is not None:
            current_user.profile.grade = update_data.profile.grade
        if update_data.profile.major is not None:
            current_user.profile.major = update_data.profile.major
        if update_data.profile.mbti is not None:
            current_user.profile.mbti = update_data.profile.mbti
        if update_data.profile.life_goal is not None:
            current_user.profile.life_goal = update_data.profile.life_goal
        if update_data.profile.phase is not None:
            current_user.profile.phase = update_data.profile.phase

    # Update attributes if provided
    if update_data.attributes:
        if update_data.attributes.academic is not None:
            current_user.attributes.academic = update_data.attributes.academic
        if update_data.attributes.social is not None:
            current_user.attributes.social = update_data.attributes.social
        if update_data.attributes.energy is not None:
            current_user.attributes.energy = update_data.attributes.energy
        if update_data.attributes.wealth is not None:
            current_user.attributes.wealth = update_data.attributes.wealth
        if update_data.attributes.deviation is not None:
            current_user.attributes.deviation = update_data.attributes.deviation
        if update_data.attributes.emotion is not None:
            current_user.attributes.emotion = update_data.attributes.emotion

    return UserResponse(
        id=current_user.username,
        username=current_user.username,
        profile=current_user.profile,
        attributes=current_user.attributes
    )