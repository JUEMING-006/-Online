"""Configuration management for Earth Online project."""

import os
from pydantic_settings import BaseSettings
from functools import lru_cache


class Settings(BaseSettings):
    """Application settings."""

    # App
    APP_NAME: str = "地球online"
    ENVIRONMENT: str = "development"
    DEBUG: bool = True

    # MongoDB
    MONGODB_URI: str = "mongodb://localhost:27017"
    MONGODB_DB_NAME: str = "earth_online"

    # Redis
    REDIS_HOST: str = "localhost"
    REDIS_PORT: int = 6379
    REDIS_DB: int = 0

    # JWT
    JWT_SECRET_KEY: str = "change-this-to-a-secure-random-string-in-production-env"
    JWT_ALGORITHM: str = "HS256"
    JWT_EXPIRATION_HOURS: int = 24 * 7  # 7 days

    # CORS（逗号分隔的允许域名，局域网IP可在.env中追加以支持手机访问）
    CORS_ORIGINS: str = "http://localhost:3000,http://127.0.0.1:3000"

    # Rate Limiting
    RATE_LIMIT_LOGIN: str = "5/minute"  # 登录接口限制
    RATE_LIMIT_DEFAULT: str = "60/minute"  # 默认限制

    # LLM (阿里千问 / OpenAI 兼容)
    LLM_API_KEY: str = ""
    LLM_BASE_URL: str = "https://dashscope.aliyuncs.com/compatible-mode/v1"
    LLM_MODEL: str = "qwen-plus"

    # OCR (optional)
    OCR_SERVICE_URL: str = ""

    # 地理围栏
    GEO_FENCE_ENABLED: bool = True
    GEO_ALLOWED_REGION_NAME: str = "中山市"
    GEO_CENTER_LAT: float = 22.5176
    GEO_CENTER_LNG: float = 113.3926
    GEO_RADIUS_KM: float = 50.0

    # 管理员
    ADMIN_USERNAMES: str = "admin"  # 逗号分隔的管理员用户名

    # Session
    SESSION_EXPIRE_SECONDS: int = 60 * 60 * 24 * 7  # 7 days

    class Config:
        env_file = ".env"
        case_sensitive = True
        extra = "ignore"
        frozen = False


@lru_cache()
def get_settings() -> Settings:
    """Get cached settings instance."""
    return Settings()