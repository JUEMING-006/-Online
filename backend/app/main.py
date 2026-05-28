"""Main FastAPI application."""

import logging
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .config import get_settings
from .db import users_col, simulations_col, schedules_col, reviews_col, feedback_col
from .api.v1 import auth, users, schedules, simulate, reviews, wisdom, rank, feedback, admin

settings = get_settings()

# 配置日志
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s"
)
logger = logging.getLogger("earth_online")

app = FastAPI(
    title=settings.APP_NAME,
    version="2.0",
    description="基于真实日程的AI推演与行为干预平台"
)

# CORS - 从配置读取允许的源
cors_origins = [origin.strip() for origin in settings.CORS_ORIGINS.split(",")]

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)

# Register routes
app.include_router(auth.router, prefix="/api/v1/auth", tags=["认证"])
app.include_router(users.router, prefix="/api/v1/users", tags=["用户"])
app.include_router(schedules.router, prefix="/api/v1/schedules", tags=["日程"])
app.include_router(simulate.router, prefix="/api/v1/simulate", tags=["推演"])
app.include_router(reviews.router, prefix="/api/v1/reviews", tags=["复盘"])
app.include_router(wisdom.router, prefix="/api/v1/wisdom", tags=["群体智慧"])
app.include_router(rank.router, prefix="/api/v1/rankings", tags=["排行榜"])
app.include_router(feedback.router, prefix="/api/v1/feedback", tags=["反馈"])
app.include_router(admin.router, prefix="/api/v1/admin", tags=["管理员"])


@app.on_event("startup")
async def startup_event():
    # Create MongoDB indexes
    await users_col.create_index("username", unique=True)
    await simulations_col.create_index("user_id")
    await schedules_col.create_index("schedule_id", unique=True)
    await reviews_col.create_index("user_id")
    await feedback_col.create_index("user_id")
    logger.info("地球online API 启动完成")


@app.exception_handler(Exception)
async def global_exception_handler(request, exc):
    logger.error(f"未处理异常: {exc}", exc_info=True)
    return JSONResponse(
        status_code=500,
        content={"detail": "服务内部错误，请稍后重试"}
    )


@app.get("/")
async def root():
    return {"message": "🌍 地球online API v2.0", "status": "running"}


@app.get("/health")
async def health():
    return {
        "status": "healthy",
        "version": "2.0",
        "environment": settings.ENVIRONMENT
    }
