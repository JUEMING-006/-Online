"""MongoDB database connection module."""

from motor.motor_asyncio import AsyncIOMotorClient
from .config import get_settings

settings = get_settings()
client = AsyncIOMotorClient(settings.MONGODB_URI)
db = client[settings.MONGODB_DB_NAME]

# Collections
users_col = db["users"]
simulations_col = db["simulations"]
schedules_col = db["schedules"]
reviews_col = db["reviews"]
feedback_col = db["feedback"]
