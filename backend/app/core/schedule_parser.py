"""Schedule parsing engine.

This module handles parsing of schedule input (text/OCR) and identifies conflicts.
"""

import re
from datetime import datetime, timedelta, date
from typing import List, Optional, Tuple
from dateutil import parser as date_parser

from ..models.schedule import ParsedEvent, CoreConflict


# Time pattern mappings
TIME_PATTERNS = {
    r"早[八8]": ("08:00", "09:40"),
    r"上午\d+": None,  # Will be calculated
    r"下午\d+": None,
    r"晚上\d+": None,
    r"中午": ("12:00", "13:30"),
    r"凌晨": ("00:00", "06:00"),
}

# Event type keywords
EVENT_TYPE_KEYWORDS = {
    "class": ["课", "讲座", " lecture", "讲堂", "高数", "线代", "英语"],
    "exam": ["考试", "期中", "期末", "quiz", "midterm"],
    "meeting": ["会", "讨论", "组会", "meeting", "导师"],
    "activity": ["社团", "活动", "聚餐", "聚会", "party", "团建", "运动", "跑步", "打球"],
    "work": ["实习", "兼职", "打工", "job"],
}


def parse_time_expression(time_str: str, base_date: date) -> Tuple[datetime, datetime]:
    """Parse time expression to datetime range.

    Args:
        time_str: Time expression like "早八", "下午3点"
        base_date: Base date for the schedule

    Returns:
        Tuple of (start_time, end_time)
    """
    time_str = time_str.strip()

    # Handle "早八" or "早八点"
    if match := re.search(r"早[八8](点)?", time_str):
        return (
            datetime.combine(base_date, datetime.min.time().replace(hour=8)),
            datetime.combine(base_date, datetime.min.time().replace(hour=9, minute=40))
        )

    # Handle "下午X点"
    if match := re.search(r"下午(\d+)点", time_str):
        hour = int(match.group(1))
        return (
            datetime.combine(base_date, datetime.min.time().replace(hour=hour)),
            datetime.combine(base_date, datetime.min.time().replace(hour=hour + 2))
        )

    # Handle "晚上X点"
    if match := re.search(r"晚上(\d+)点", time_str):
        hour = int(match.group(1))
        if hour < 12:
            hour += 12
        return (
            datetime.combine(base_date, datetime.min.time().replace(hour=hour)),
            datetime.combine(base_date, datetime.min.time().replace(hour=hour + 2))
        )

    # Handle specific time like "15:00"
    if ":" in time_str:
        try:
            dt = date_parser.parse(time_str)
            return (
                datetime.combine(base_date, dt.time()),
                datetime.combine(base_date, (dt + timedelta(hours=2)).time())
            )
        except:
            pass

    # Default: 1 hour duration starting from now
    now = datetime.now()
    return now, now + timedelta(hours=1)


def extract_event_type(event_text: str) -> str:
    """Extract event type from event text.

    Args:
        event_text: The event description

    Returns:
        Event type string
    """
    event_text_lower = event_text.lower()

    for event_type, keywords in EVENT_TYPE_KEYWORDS.items():
        for keyword in keywords:
            if keyword in event_text_lower:
                return event_type

    return "free"


def parse_schedule_text(text: str, schedule_date: date) -> List[ParsedEvent]:
    """Parse free-text schedule into structured events.

    Args:
        text: Free-text schedule description
        schedule_date: The date of the schedule

    Returns:
        List of parsed events
    """
    events = []

    # Split by common separators
    segments = re.split(r"[，,。.；;](?=\S)|(?<=[。)])\s*(?=[明后大今])", text)

    for segment in segments:
        segment = segment.strip()
        if not segment:
            continue

        # Try to extract time from segment
        time_match = re.search(
            r"(早[八8]点?|上午\d+[时点]?|下午\d+[时点]?|晚上\d+[时点]?|中午|\d+[:：]\d+|\d+点)",
            segment
        )

        if time_match:
            time_expr = time_match.group(0)
            start_time, end_time = parse_time_expression(time_expr, schedule_date)

            # Extract event title (remove time expression)
            title = re.sub(
                r"(早[八8]点?|上午\d+[时点]?|下午\d+[时点]?|晚上\d+[时点]?|中午|\d+[:：]\d+|\d+点)",
                "",
                segment
            ).strip()

            # Remove leading/trailing punctuation
            title = re.sub(r"^[，。,、\s]+|[，。,、\s]+$", "", title)

            if title:
                events.append(ParsedEvent(
                    title=title,
                    start_time=start_time,
                    end_time=end_time,
                    event_type=extract_event_type(title),
                    location="",  # Would need NLP to extract
                    attributes_impact={}
                ))

    return events


# Conflict type weights for priority sorting
CONFLICT_WEIGHTS = {"time_overlap": 3, "energy": 2, "balance": 1, "general": 0}


def _weight_to_priority(weight: int) -> str:
    """Map conflict weight to priority label."""
    if weight >= 3:
        return "high"
    elif weight >= 2:
        return "medium"
    return "low"


def detect_conflicts(events: List[ParsedEvent], user_profile: Optional[dict] = None) -> List[CoreConflict]:
    """Detect conflicts and choice points in the schedule.

    Args:
        events: List of parsed events
        user_profile: Optional user profile for personalized conflict detection

    Returns:
        List of identified conflicts with preset options, sorted by weight descending
    """
    conflicts: List[Tuple[int, CoreConflict]] = []  # (weight, conflict)

    # Sort events by start time
    sorted_events = sorted(events, key=lambda e: e.start_time)

    # Detect time overlaps
    for i, event1 in enumerate(sorted_events):
        for event2 in sorted_events[i + 1:]:
            # Check overlap
            if event1.end_time > event2.start_time and event1.start_time < event2.end_time:
                conflict_desc = f"时间冲突: {event1.title} 和 {event2.title}"
                w = CONFLICT_WEIGHTS["time_overlap"]
                conflicts.append((w, CoreConflict(
                    description=conflict_desc,
                    priority=_weight_to_priority(w),
                    options=[
                        f"选择{event1.title}",
                        f"选择{event2.title}",
                        f"两者都参加（可能影响质量）",
                        "两者都不参加（寻找替代方案）"
                    ]
                )))

    # Detect energy conflicts (events requiring high energy close together)
    high_energy_events = [
        e for e in events
        if e.event_type in ["activity", "exam"]
    ]

    if len(high_energy_events) >= 2:
        # Check if within 24 hours
        for i, e1 in enumerate(high_energy_events):
            for e2 in high_energy_events[i + 1:]:
                hours_diff = abs((e2.start_time - e1.end_time).total_seconds() / 3600)
                if hours_diff < 24:
                    conflict_desc = f"精力分配：{e1.title} 和 {e2.title} 相距不足24小时"
                    w = CONFLICT_WEIGHTS["energy"]
                    conflicts.append((w, CoreConflict(
                        description=conflict_desc,
                        priority=_weight_to_priority(w),
                        options=[
                            f"优先{e1.title}，{e2.title}降低投入",
                            f"优先{e2.title}，{e1.title}降低投入",
                            "全力以赴两者（可能透支精力）",
                            "放弃其中一项"
                        ]
                    )))

    # Detect work-life balance conflicts
    work_study_events = [e for e in events if e.event_type in ["class", "work"]]
    social_events = [e for e in events if e.event_type in ["activity", "meeting"]]

    if len(work_study_events) >= 2 and len(social_events) >= 1:
        conflict_desc = "学业与社交平衡：明天有学习和社交活动"
        w = CONFLICT_WEIGHTS["balance"]
        conflicts.append((w, CoreConflict(
            description=conflict_desc,
            priority=_weight_to_priority(w),
            options=[
                "以学业为重，减少社交投入",
                "优先社交，延迟学习任务",
                "合理分配时间，两者兼顾",
                "完全放弃社交，专注学业"
            ]
        )))

    # If no conflicts detected but there are multiple events, create a general choice point
    if not conflicts and len(events) >= 2:
        w = CONFLICT_WEIGHTS["general"]
        conflicts.append((w, CoreConflict(
            description="明日行程选择：如何安排你的时间？",
            priority=_weight_to_priority(w),
            options=[
                "专注学业，抓紧时间学习",
                "均衡发展，学业社交兼顾",
                "放松为主，享受校园生活",
                "灵活应变，随机应变"
            ]
        )))

    # Sort by weight descending and return only CoreConflict objects
    conflicts.sort(key=lambda x: x[0], reverse=True)
    return [c for _, c in conflicts]


class ScheduleParser:
    """Main schedule parsing engine."""

    def __init__(self):
        self.event_type_keywords = EVENT_TYPE_KEYWORDS

    def parse(self, content: str, schedule_date: date, source: str = "manual") -> Tuple[List[ParsedEvent], List[CoreConflict]]:
        """Parse schedule content into events and identify conflicts.

        Args:
            content: The schedule content (text or OCR result)
            schedule_date: The date of the schedule
            source: Source type (manual, ocr, edu_system)

        Returns:
            Tuple of (parsed_events, identified_conflicts)
        """
        if source == "ocr":
            # For OCR, first try to clean up common OCR errors
            content = self._clean_ocr_text(content)

        # Parse events
        events = parse_schedule_text(content, schedule_date)

        # Detect conflicts
        conflicts = detect_conflicts(events)

        return events, conflicts

    def _clean_ocr_text(self, text: str) -> str:
        """Clean common OCR errors.

        Args:
            text: Raw OCR text

        Returns:
            Cleaned text
        """
        # Replace common OCR mistakes
        replacements = {
            "３": "3",
            "５": "5",
            "８": "8",
            "０": "0",
            "１": "1",
            "２": "2",
            "：": ":",
            "。": ".",
            "，": ",",
        }

        for old, new in replacements.items():
            text = text.replace(old, new)

        return text