"""Authentication API routes."""

import math
from datetime import datetime, timedelta
from typing import Optional
from collections import defaultdict
from fastapi import APIRouter, HTTPException, Depends, Request, status
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from jose import JWTError, jwt
from passlib.context import CryptContext
from pydantic import BaseModel

from ...config import get_settings
from ...db import users_col
from ...models.user import User, UserCreate, UserLogin, UserResponse
from ...models.user import Profile, Attributes

router = APIRouter()

settings = get_settings()
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/v1/auth/token")

# 登录速率限制
LOGIN_ATTEMPTS: dict = defaultdict(list)
MAX_LOGIN_ATTEMPTS = 5
LOGIN_WINDOW_SECONDS = 60


def check_rate_limit(ip: str) -> bool:
    """检查IP是否超过登录速率限制"""
    now = datetime.utcnow()
    # 清理过期记录
    LOGIN_ATTEMPTS[ip] = [
        t for t in LOGIN_ATTEMPTS[ip]
        if (now - t).total_seconds() < LOGIN_WINDOW_SECONDS
    ]
    if len(LOGIN_ATTEMPTS[ip]) >= MAX_LOGIN_ATTEMPTS:
        return False
    LOGIN_ATTEMPTS[ip].append(now)
    return True


class LocationVerifyRequest(BaseModel):
    latitude: float
    longitude: float


class LocationVerifyResponse(BaseModel):
    allowed: bool
    region_name: str
    message: str


def haversine_distance(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Calculate distance between two points in km using Haversine formula."""
    R = 6371  # Earth radius in km
    dlat = math.radians(lat2 - lat1)
    dlon = math.radians(lon2 - lon1)
    a = math.sin(dlat/2)**2 + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlon/2)**2
    c = 2 * math.asin(math.sqrt(a))
    return R * c


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    """Create JWT access token."""
    to_encode = data.copy()
    expire = datetime.utcnow() + (expires_delta or timedelta(hours=24))
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)


def verify_password(plain: str, hashed: str) -> bool:
    """Verify password."""
    return pwd_context.verify(plain, hashed)


def get_password_hash(password: str) -> str:
    """Hash password."""
    return pwd_context.hash(password)


async def get_user(username: str) -> Optional[User]:
    """Get user from database."""
    user_data = await users_col.find_one({"username": username})
    if user_data:
        user_data["_id"] = str(user_data["_id"])  # ObjectId -> str
        return User(**user_data)
    return None


async def authenticate_user(username: str, password: str) -> Optional[User]:
    """Authenticate user."""
    user = await get_user(username)
    if not user:
        return None
    if not verify_password(password, user.password_hash):
        return None
    return user


async def get_current_user(token: str = Depends(oauth2_scheme)) -> User:
    """Get current user from token."""
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid authentication credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, settings.JWT_SECRET_KEY, algorithms=[settings.JWT_ALGORITHM])
        username: str = payload.get("sub")
        if username is None:
            raise credentials_exception
    except JWTError:
        raise credentials_exception

    user = await get_user(username)
    if user is None:
        raise credentials_exception
    return user


@router.post("/register", response_model=UserResponse)
async def register(user_data: UserCreate):
    """Register new user."""
    existing = await users_col.find_one({"username": user_data.username})
    if existing:
        raise HTTPException(
            status_code=400,
            detail="Username already registered"
        )

    # Create user with defaults
    user = User(
        username=user_data.username,
        password_hash=get_password_hash(user_data.password),
        profile=Profile(),
        attributes=Attributes()
    )

    user_dict = user.model_dump(exclude={"id"})
    user_dict["username"] = user.username
    await users_col.insert_one(user_dict)

    # 判断是否管理员
    admin_list = [name.strip() for name in settings.ADMIN_USERNAMES.split(",")]
    user_role = "admin" if user.username in admin_list else "user"

    return UserResponse(
        id=user.username,
        username=user.username,
        role=user_role,
        profile=user.profile,
        attributes=user.attributes
    )


@router.post("/login")
async def login(user_data: UserLogin, request: Request):
    """Login user."""
    # 速率限制检查
    client_ip = request.client.host if request.client else "unknown"
    if not check_rate_limit(client_ip):
        raise HTTPException(
            status_code=429,
            detail="登录尝试过于频繁，请1分钟后再试"
        )

    user = await authenticate_user(user_data.username, user_data.password)
    if not user:
        raise HTTPException(
            status_code=401,
            detail="Incorrect username or password",
            headers={"WWW-Authenticate": "Bearer"},
        )

    # 黑名单检查
    if user.status == "blacklisted":
        raise HTTPException(status_code=403, detail="您的账号已被禁用")

    # 记录最后登录时间
    await users_col.update_one({"username": user_data.username}, {"$set": {"last_login_at": datetime.utcnow()}})

    access_token = create_access_token(data={"sub": user.username})

    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": UserResponse(
            id=user.username,
            username=user.username,
            role="admin" if user.username in [n.strip() for n in settings.ADMIN_USERNAMES.split(",")] else "user",
            profile=user.profile,
            attributes=user.attributes
        )
    }


@router.post("/token")
async def login_for_access_token(request: Request, form_data: OAuth2PasswordRequestForm = Depends()):
    """OAuth2 compatible token endpoint."""
    # 速率限制检查
    client_ip = request.client.host if request.client else "unknown"
    if not check_rate_limit(client_ip):
        raise HTTPException(
            status_code=429,
            detail="登录尝试过于频繁，请1分钟后再试"
        )

    user = await authenticate_user(form_data.username, form_data.password)
    if not user:
        raise HTTPException(
            status_code=401,
            detail="Incorrect username or password",
            headers={"WWW-Authenticate": "Bearer"},
        )

    # 黑名单检查
    if user.status == "blacklisted":
        raise HTTPException(status_code=403, detail="您的账号已被禁用")

    # 记录最后登录时间
    await users_col.update_one({"username": form_data.username}, {"$set": {"last_login_at": datetime.utcnow()}})

    access_token = create_access_token(data={"sub": user.username})

    return {
        "access_token": access_token,
        "token_type": "bearer"
    }


@router.post("/verify-location", response_model=LocationVerifyResponse)
async def verify_location(location: LocationVerifyRequest):
    """Verify if user location is within allowed region."""
    if not settings.GEO_FENCE_ENABLED:
        return LocationVerifyResponse(allowed=True, region_name="全球", message="地理围栏未启用")

    distance = haversine_distance(
        location.latitude, location.longitude,
        settings.GEO_CENTER_LAT, settings.GEO_CENTER_LNG
    )

    allowed = distance <= settings.GEO_RADIUS_KM
    if allowed:
        return LocationVerifyResponse(
            allowed=True,
            region_name=settings.GEO_ALLOWED_REGION_NAME,
            message=f"您在{settings.GEO_ALLOWED_REGION_NAME}服务区域内"
        )
    else:
        return LocationVerifyResponse(
            allowed=False,
            region_name=settings.GEO_ALLOWED_REGION_NAME,
            message=f"您不在{settings.GEO_ALLOWED_REGION_NAME}服务区域内，无法使用本服务"
        )