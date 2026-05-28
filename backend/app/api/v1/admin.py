"""Admin management API routes."""

import logging
from datetime import datetime
from typing import Optional, List
from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel

from ...config import get_settings
from ...models.user import User, UserResponse
from .auth import get_current_user
from ...db import users_col

router = APIRouter()
settings = get_settings()
logger = logging.getLogger("earth_online.admin")


async def require_admin(current_user: User = Depends(get_current_user)):
    """Require admin role."""
    admin_list = [name.strip() for name in settings.ADMIN_USERNAMES.split(",")]
    if current_user.username not in admin_list:
        logger.warning(f"非管理员访问尝试: {current_user.username}")
        raise HTTPException(status_code=403, detail="需要管理员权限")
    return current_user


class AdminUserResponse(BaseModel):
    username: str
    role: str
    status: str
    is_observed: bool
    created_at: datetime
    last_login_at: Optional[datetime] = None
    login_location: Optional[str] = None
    profile: dict = {}
    attributes: dict = {}


class GeoConfigResponse(BaseModel):
    enabled: bool
    region_name: str
    center_lat: float
    center_lng: float
    radius_km: float


class GeoConfigUpdate(BaseModel):
    enabled: Optional[bool] = None
    region_name: Optional[str] = None
    center_lat: Optional[float] = None
    center_lng: Optional[float] = None
    radius_km: Optional[float] = None


@router.get("/users", response_model=List[AdminUserResponse])
async def list_users(
    search: Optional[str] = None,
    status: Optional[str] = None,
    current_user: User = Depends(require_admin)
):
    """Get all users list."""
    users = []
    query = {}
    if status:
        query["status"] = status
    async for user_data in users_col.find(query):
        username = user_data.get("username", str(user_data.get("_id", "")))
        if search and search.lower() not in username.lower():
            continue
        users.append(AdminUserResponse(
            username=username,
            role=user_data.get("role", "user"),
            status=user_data.get("status", "active"),
            is_observed=user_data.get("is_observed", False),
            created_at=user_data.get("created_at", datetime.utcnow()),
            last_login_at=user_data.get("last_login_at"),
            login_location=user_data.get("login_location"),
            profile=user_data.get("profile", {}),
            attributes=user_data.get("attributes", {}),
        ))
    return users


@router.get("/users/{username}", response_model=AdminUserResponse)
async def get_user_detail(username: str, current_user: User = Depends(require_admin)):
    """Get single user detail."""
    user_data = await users_col.find_one({"username": username})
    if not user_data:
        raise HTTPException(404, "用户不存在")
    return AdminUserResponse(
        username=username,
        role=user_data.get("role", "user"),
        status=user_data.get("status", "active"),
        is_observed=user_data.get("is_observed", False),
        created_at=user_data.get("created_at", datetime.utcnow()),
        last_login_at=user_data.get("last_login_at"),
        login_location=user_data.get("login_location"),
        profile=user_data.get("profile", {}),
        attributes=user_data.get("attributes", {}),
    )


@router.delete("/users/{username}")
async def delete_user(username: str, current_user: User = Depends(require_admin)):
    """Delete a user."""
    user_data = await users_col.find_one({"username": username})
    if not user_data:
        raise HTTPException(404, "用户不存在")
    if username == current_user.username:
        raise HTTPException(400, "不能删除自己的账号")
    await users_col.delete_one({"username": username})
    logger.info(f"管理员 {current_user.username} 执行了 删除用户 操作，目标用户: {username}")
    return {"message": f"用户 {username} 已删除"}


@router.put("/users/{username}/blacklist")
async def toggle_blacklist(username: str, current_user: User = Depends(require_admin)):
    """Toggle user blacklist status."""
    user_data = await users_col.find_one({"username": username})
    if not user_data:
        raise HTTPException(404, "用户不存在")
    if username == current_user.username:
        raise HTTPException(400, "不能拉黑自己")
    current_status = user_data.get("status", "active")
    new_status = "active" if current_status == "blacklisted" else "blacklisted"
    await users_col.update_one({"username": username}, {"$set": {"status": new_status}})
    logger.info(f"管理员 {current_user.username} 执行了 切换黑名单 操作，目标用户: {username}，新状态: {new_status}")
    return {"message": f"用户 {username} 状态已更新为 {new_status}", "status": new_status}


@router.put("/users/{username}/observe")
async def toggle_observe(username: str, current_user: User = Depends(require_admin)):
    """Toggle user observe status."""
    user_data = await users_col.find_one({"username": username})
    if not user_data:
        raise HTTPException(404, "用户不存在")
    current_observed = user_data.get("is_observed", False)
    await users_col.update_one({"username": username}, {"$set": {"is_observed": not current_observed}})
    logger.info(f"管理员 {current_user.username} 执行了 切换观测状态 操作，目标用户: {username}，新状态: {not current_observed}")
    return {"message": f"用户 {username} 观测状态已更新", "is_observed": not current_observed}


@router.get("/geo-config", response_model=GeoConfigResponse)
async def get_geo_config(current_user: User = Depends(require_admin)):
    """Get current geo-fence configuration."""
    return GeoConfigResponse(
        enabled=settings.GEO_FENCE_ENABLED,
        region_name=settings.GEO_ALLOWED_REGION_NAME,
        center_lat=settings.GEO_CENTER_LAT,
        center_lng=settings.GEO_CENTER_LNG,
        radius_km=settings.GEO_RADIUS_KM,
    )


@router.put("/geo-config", response_model=GeoConfigResponse)
async def update_geo_config(config: GeoConfigUpdate, current_user: User = Depends(require_admin)):
    """Update geo-fence configuration (runtime only, does not persist to .env)."""
    if config.enabled is not None:
        settings.GEO_FENCE_ENABLED = config.enabled
    if config.region_name is not None:
        settings.GEO_ALLOWED_REGION_NAME = config.region_name
    if config.center_lat is not None:
        settings.GEO_CENTER_LAT = config.center_lat
    if config.center_lng is not None:
        settings.GEO_CENTER_LNG = config.center_lng
    if config.radius_km is not None:
        settings.GEO_RADIUS_KM = config.radius_km
    return GeoConfigResponse(
        enabled=settings.GEO_FENCE_ENABLED,
        region_name=settings.GEO_ALLOWED_REGION_NAME,
        center_lat=settings.GEO_CENTER_LAT,
        center_lng=settings.GEO_CENTER_LNG,
        radius_km=settings.GEO_RADIUS_KM,
    )
