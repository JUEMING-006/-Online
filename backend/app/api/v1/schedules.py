"""Schedule API routes."""

from datetime import datetime, date, timedelta
from typing import List, Optional
from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel

from .auth import get_current_user
from ...models.schedule import Schedule, ScheduleCreate, ScheduleUpdate, ParsedEvent, CoreConflict
from ...models.user import User
from ...core.schedule_parser import ScheduleParser, detect_conflicts
from ...ai.llm_client import LLMClient
from ...db import schedules_col

router = APIRouter()


def _serialize_for_mongo(obj):
    """递归将 date 对象转为 isoformat 字符串，datetime 转为 isoformat，确保 MongoDB/BSON 兼容。"""
    if isinstance(obj, dict):
        return {k: _serialize_for_mongo(v) for k, v in obj.items()}
    elif isinstance(obj, list):
        return [_serialize_for_mongo(item) for item in obj]
    elif isinstance(obj, datetime):
        return obj.isoformat()
    elif isinstance(obj, date):
        return obj.isoformat()
    return obj


class EventCreate(BaseModel):
    """Schema for adding a single event to an existing schedule."""
    title: str
    start_time: Optional[str] = None  # "HH:MM" or ISO datetime
    end_time: Optional[str] = None
    event_type: Optional[str] = "general"
    location: Optional[str] = None


class EventUpdate(BaseModel):
    """Schema for partially updating a single event."""
    title: Optional[str] = None
    start_time: Optional[str] = None
    end_time: Optional[str] = None
    event_type: Optional[str] = None
    location: Optional[str] = None


def _to_datetime(time_str: Optional[str], base_date) -> Optional[datetime]:
    """Combine a "HH:MM" string (or ISO datetime) with the schedule's base date."""
    if not time_str:
        return None
    if isinstance(base_date, str):
        try:
            base_date = datetime.strptime(base_date, "%Y-%m-%d").date()
        except ValueError:
            base_date = datetime.now().date()
    elif isinstance(base_date, datetime):
        base_date = base_date.date()
    try:
        if "T" in time_str:
            return datetime.fromisoformat(time_str)
        # HH:MM or HH:MM:SS
        time_part = datetime.strptime(time_str[:5], "%H:%M").time()
        return datetime.combine(base_date, time_part)
    except Exception:
        return None


def _sort_key(event: dict):
    st = event.get("start_time")
    if isinstance(st, datetime):
        return st
    if isinstance(st, str) and st:
        try:
            return datetime.fromisoformat(st)
        except Exception:
            return datetime.max
    return datetime.max

# Initialize parser (fallback)
schedule_parser = ScheduleParser()


async def _parse_schedule_with_llm(content: str, schedule_date: str, base_date) -> tuple:
    """使用LLM解析日程文本为结构化事件列表。"""
    import json
    import re

    llm = LLMClient()

    system_prompt = """你是一个日程解析助手。请将用户输入的日程文字解析为精确的结构化事件列表。

输出要求：
1. 只输出合法JSON数组，不要包含任何其他文字
2. 每个事件格式：{"title": "事件标题", "start_time": "HH:MM", "end_time": "HH:MM", "event_type": "class|exam|meeting|activity|work|general", "location": "地点（如有）"}
3. 如果时间不明确，根据常识推断（如"早八"=08:00-09:40，"午饭"=12:00-13:00）
4. 如果结束时间无法确定，设为开始时间+1小时
5. 只提取用户文本中明确提到的事件，不要添加虚构事件

示例输入："明天早八高数，下午两点组会，晚上健身"
示例输出：[{"title":"高数课","start_time":"08:00","end_time":"09:40","event_type":"class","location":""},{"title":"组会","start_time":"14:00","end_time":"15:00","event_type":"meeting","location":""},{"title":"健身","start_time":"19:00","end_time":"20:00","event_type":"activity","location":""}]"""

    user_prompt = f"日期：{schedule_date}\n用户输入：{content}"

    # 使用非流式调用
    result = await llm.generate(
        prompt=user_prompt,
        system_prompt=system_prompt,
        temperature=0.3,
    )

    # 解析LLM返回的JSON
    events = []
    conflicts = []
    try:
        # 尝试提取JSON数组
        match = re.search(r'\[.*\]', result, re.DOTALL)
        if match:
            raw_events = json.loads(match.group(0))
            for evt in raw_events:
                start_str = evt.get("start_time", "09:00")
                end_str = evt.get("end_time", "10:00")
                # 将 HH:MM 转换为 datetime
                try:
                    start_time = datetime.combine(
                        base_date,
                        datetime.strptime(start_str[:5], "%H:%M").time()
                    )
                except Exception:
                    start_time = datetime.combine(base_date, datetime.strptime("09:00", "%H:%M").time())
                try:
                    end_time = datetime.combine(
                        base_date,
                        datetime.strptime(end_str[:5], "%H:%M").time()
                    )
                except Exception:
                    end_time = start_time + timedelta(hours=1)

                events.append(ParsedEvent(
                    title=evt.get("title", "未命名事件"),
                    start_time=start_time,
                    end_time=end_time,
                    event_type=evt.get("event_type", "general"),
                    location=evt.get("location", ""),
                ))
    except (json.JSONDecodeError, Exception):
        pass

    # 检测冲突
    if events:
        conflicts = detect_conflicts(events)

    return events, conflicts


@router.post("/upload")
async def upload_schedule(
    schedule_data: ScheduleCreate,
    current_user: User = Depends(get_current_user)
):
    """Upload schedule - text or OCR image."""
    schedule_date = datetime.strptime(schedule_data.date, "%Y-%m-%d").date()

    # 使用LLM解析日程
    events, conflicts = await _parse_schedule_with_llm(
        schedule_data.content,
        schedule_data.date,
        schedule_date
    )

    # 如果LLM解析失败（返回空），回退到规则解析器
    if not events:
        events, conflicts = schedule_parser.parse(
            schedule_data.content,
            schedule_date,
            source=schedule_data.type
        )

    # Create schedule record
    schedule = Schedule(
        user_id=current_user.username,
        date=schedule_date,
        source=schedule_data.type,
        raw_content=schedule_data.content,
        parsed_events=events,
        core_conflicts=conflicts
    )

    # Store
    schedule_id = f"{current_user.username}_{schedule_data.date}"
    doc = _serialize_for_mongo(schedule.model_dump())
    doc["_id"] = schedule_id
    doc["schedule_id"] = schedule_id
    await schedules_col.replace_one({"_id": schedule_id}, doc, upsert=True)

    return {
        "schedule_id": schedule_id,
        "date": schedule_data.date,
        "parsed_events": [e.model_dump() for e in events],
        "core_conflicts": [c.model_dump() for c in conflicts],
        "message": f"成功解析 {len(events)} 个事件，发现 {len(conflicts)} 个抉择点"
    }


@router.get("/tomorrow")
async def get_tomorrow_schedule(current_user: User = Depends(get_current_user)):
    """Get tomorrow's parsed schedule and conflicts."""
    user_id = current_user.username
    tomorrow = (datetime.now() + timedelta(days=1)).date().isoformat()
    schedule_id = f"{user_id}_{tomorrow}"

    schedule_data = await schedules_col.find_one({"_id": schedule_id})
    if not schedule_data:
        # Return empty if no schedule for tomorrow
        return {
            "schedule_id": None,
            "date": tomorrow,
            "parsed_events": [],
            "core_conflicts": [],
            "message": "明日暂无日程，请先上传"
        }

    return {
        "schedule_id": schedule_id,
        "date": tomorrow,
        "parsed_events": schedule_data.get("parsed_events", []),
        "core_conflicts": schedule_data.get("core_conflicts", [])
    }


@router.put("/{schedule_id}")
async def update_schedule(
    schedule_id: str,
    update_data: ScheduleUpdate,
    current_user: User = Depends(get_current_user)
):
    """Manually correct parsed schedule."""
    schedule_data = await schedules_col.find_one({"_id": schedule_id})
    if not schedule_data:
        raise HTTPException(status_code=404, detail="Schedule not found")

    update_fields = {}
    if update_data.parsed_events is not None:
        update_fields["parsed_events"] = _serialize_for_mongo([e.model_dump() for e in update_data.parsed_events])

    if update_data.core_conflicts is not None:
        update_fields["core_conflicts"] = _serialize_for_mongo([c.model_dump() for c in update_data.core_conflicts])

    if update_fields:
        await schedules_col.update_one({"_id": schedule_id}, {"$set": update_fields})

    return {
        "schedule_id": schedule_id,
        "updated": True,
        "message": "日程更新成功"
    }


@router.post("/{schedule_id}/event")
async def add_event(
    schedule_id: str,
    event: EventCreate,
    current_user: User = Depends(get_current_user),
):
    """Append a single event to an existing schedule."""
    schedule_data = await schedules_col.find_one({"_id": schedule_id})
    if not schedule_data:
        raise HTTPException(status_code=404, detail="Schedule not found")

    base_date = schedule_data.get("date")

    new_event = {
        "title": event.title,
        "start_time": _to_datetime(event.start_time, base_date),
        "end_time": _to_datetime(event.end_time, base_date),
        "event_type": event.event_type or "general",
        "location": event.location,
        "attributes_impact": {},
    }

    events = list(schedule_data.get("parsed_events", []))
    events.append(new_event)
    events.sort(key=_sort_key)
    await schedules_col.update_one({"_id": schedule_id}, {"$set": {"parsed_events": _serialize_for_mongo(events)}})

    return {
        "schedule_id": schedule_id,
        "parsed_events": events,
        "message": "事件添加成功",
    }


@router.delete("/{schedule_id}/event/{event_index}")
async def delete_event(
    schedule_id: str,
    event_index: int,
    current_user: User = Depends(get_current_user),
):
    """Delete a single event by index."""
    schedule_data = await schedules_col.find_one({"_id": schedule_id})
    if not schedule_data:
        raise HTTPException(status_code=404, detail="Schedule not found")

    events = list(schedule_data.get("parsed_events", []))

    if event_index < 0 or event_index >= len(events):
        raise HTTPException(status_code=404, detail="Event index out of range")

    removed = events.pop(event_index)
    await schedules_col.update_one({"_id": schedule_id}, {"$set": {"parsed_events": events}})

    return {
        "schedule_id": schedule_id,
        "removed": removed,
        "parsed_events": events,
        "message": "事件删除成功",
    }


@router.put("/{schedule_id}/event/{event_index}")
async def update_event(
    schedule_id: str,
    event_index: int,
    event_data: EventUpdate,
    current_user: User = Depends(get_current_user),
):
    """Patch a single event in place."""
    schedule_data = await schedules_col.find_one({"_id": schedule_id})
    if not schedule_data:
        raise HTTPException(status_code=404, detail="Schedule not found")

    events = list(schedule_data.get("parsed_events", []))

    if event_index < 0 or event_index >= len(events):
        raise HTTPException(status_code=404, detail="Event index out of range")

    base_date = schedule_data.get("date")
    target = dict(events[event_index])

    if event_data.title is not None:
        target["title"] = event_data.title
    if event_data.start_time is not None:
        target["start_time"] = _to_datetime(event_data.start_time, base_date)
    if event_data.end_time is not None:
        target["end_time"] = _to_datetime(event_data.end_time, base_date)
    if event_data.event_type is not None:
        target["event_type"] = event_data.event_type
    if event_data.location is not None:
        target["location"] = event_data.location

    events[event_index] = target
    events.sort(key=_sort_key)

    # Recalculate conflicts after event update
    parsed_event_objects = [ParsedEvent(**e) if isinstance(e, dict) else e for e in events]
    new_conflicts = detect_conflicts(parsed_event_objects)
    conflicts_data = [c.model_dump() for c in new_conflicts]

    await schedules_col.update_one({"_id": schedule_id}, {"$set": {
        "parsed_events": _serialize_for_mongo(events),
        "core_conflicts": _serialize_for_mongo(conflicts_data),
    }})

    return {
        "schedule_id": schedule_id,
        "event": target,
        "parsed_events": events,
        "core_conflicts": conflicts_data,
        "message": "事件更新成功",
    }


@router.get("/history")
async def get_schedule_history(
    limit: int = 10,
    current_user: User = Depends(get_current_user)
):
    """Get user's schedule history."""
    user_id = current_user.username
    docs = await schedules_col.find({"user_id": user_id}).sort("date", -1).to_list(length=limit)
    user_schedules = [
        {"schedule_id": d["_id"], "date": d.get("date"), "event_count": len(d.get("parsed_events", []))}
        for d in docs
    ]

    total = await schedules_col.count_documents({"user_id": user_id})
    return {
        "schedules": user_schedules,
        "total": total
    }