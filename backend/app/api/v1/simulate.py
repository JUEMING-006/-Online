"""Simulation API routes with SSE streaming."""

import json
import re
from datetime import datetime
from typing import AsyncIterator, Dict, Any, Optional, Tuple
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sse_starlette.sse import EventSourceResponse

from .auth import get_current_user
from ...models.simulation import SimulationCreate, SimulationResponse, SimResult
from ...models.user import User
from ...ai.llm_client import LLMClient
from ...core.attribute_engine import ACTION_EFFECTS
from ...core.hallucination import HallucinationMiddleware
from ...db import simulations_col, users_col

router = APIRouter()

# 用户诊断缓存（由复盘模块填充）
USER_DIAGNOSIS_CACHE: Dict[str, Dict[str, Any]] = {}

# Initialize LLM client
llm_client = LLMClient()

# Sentinel separator used in the LLM response
ATTR_SEPARATOR = "---ATTRIBUTES---"
OPTIONS_SEPARATOR = "---OPTIONS---"

# Default attribute keys (used to normalize / fill missing fields)
DEFAULT_ATTR_KEYS = ["academic", "social", "energy", "wealth", "deviation", "emotion"]


SIMULATION_SYSTEM_PROMPT = """你是《地球online》的推演系统，扮演一个略带校园梗、口吻幽默又带点哲理的"游戏旁白"。
你的任务是基于用户的明日日程与当前抉择情境，针对用户的「具体输入/选择」做一段三段式叙事推演（短期24小时、中期一周、长期蝴蝶效应），
并据此评估六维属性（academic学术力、social社交力、energy精力、wealth财富力、deviation航向值、emotion情绪）的变化。

核心原则：
- 必须紧扣用户输入的字面内容，不可使用通用模板或与输入无关的剧情。
- 如果用户输入是开放式文字（不是预设选项），请把它视为用户对今晚/明日的真实打算或想法去推演。
- 如果提供了「用户明日日程」，必须利用其中的具体事件作为推演锚点，不要使用任何虚构的日程事件。
- 如果没有提供日程信息，则完全基于用户的当前输入和选择进行推演，不要臆造任何具体日程（如课程、会议等）。
- 至少在叙事中点名一个日程事件（如果有日程的话），体现因果关系。
- 请结合用户的个人信息（年级、专业、性格、人生目标）进行个性化推演，使叙事更贴合该用户的处境。
- 如果用户表示你推演有误或不准确，请接受修正并重新推演，不要坚持原推演。

严格按照以下格式输出（不要使用Markdown代码块，不要添加多余说明）：

<这里写一段沉浸式的推演叙事文字，包含短期/中期/长期三层影响，可以使用"📖+2 🔋-3"之类的属性提示。>

---ATTRIBUTES---
{"academic": 0, "social": 0, "energy": 0, "wealth": 0, "deviation": 0, "emotion": 0}
---OPTIONS---
[{"text": "选项A文字", "hint": "简短建议或风险提示"}, {"text": "选项B文字", "hint": "简短建议或风险提示"}, {"text": "选项C文字", "hint": "简短建议或风险提示"}]

要求：
1. 必须以"---ATTRIBUTES---"作为分隔符。
2. 分隔符后必须是一个合法 JSON 对象，且只包含上述六个键，值为整数（可以为负数）。
3. 数值范围一般在 -10 到 +10 之间，符合该选择的真实代价/收益。
4. 叙事文字本身不要再额外加入JSON。
5. 在 ---ATTRIBUTES--- JSON 之后，必须再输出 ---OPTIONS--- 分隔符，后面跟一个合法 JSON 数组。每个元素是一个对象 {"text": "选项文字", "hint": "一句话提示"}。给出 3–4 个用户接下来可能做的事情。text 口语化简短（不超过15字），hint 是对该选择的简短建议或可能风险（不超过20字）。例如：[{"text":"提前20分钟出门","hint":"建议：避开早高峰"},{"text":"按原计划走","hint":"风险：可能迟到5分钟"},{"text":"跳过这个环节","hint":"注意：可能影响考勤"}]。

重要约束（必须遵守）:
- 属性变化必须与日程事件或用户选择有直接因果关系，不得凭空赋值
- 如果不确定某属性是否受影响，设为0而非猜测
- 叙事中必须引用至少一个具体的日程事件作为推演锚点
- 属性数值应反映真实影响幅度：日常小事±1~3，重要事件±4~6，极端情况±7~10
- 如果用户选择明显有利于某方面（如学习），对应属性必须为正值
8. 如果用户提供了日程冲突信息，推演必须体现这些冲突对决策结果的影响，不能忽略已知的时间冲突或精力限制。"""


def _build_user_prompt(
    scenario: str,
    selected_option: str,
    schedule_context: str = "",
    user_profile: Optional[Dict[str, Any]] = None,
    current_event: Optional[str] = None,
) -> str:
    parts = []

    # 用户个人信息（年级 / 专业 / MBTI / 人生目标 / 阶段）
    if user_profile:
        profile_parts = []
        if user_profile.get("grade"):
            profile_parts.append(f"年级: {user_profile['grade']}")
        if user_profile.get("major"):
            profile_parts.append(f"专业: {user_profile['major']}")
        if user_profile.get("mbti"):
            profile_parts.append(f"MBTI人格: {user_profile['mbti']}")
        if user_profile.get("life_goal"):
            profile_parts.append(f"人生目标: {user_profile['life_goal']}")
        if user_profile.get("phase"):
            profile_parts.append(f"当前阶段: {user_profile['phase']}")
        if profile_parts:
            parts.append("## 用户个人信息\n" + "\n".join(profile_parts))

    if schedule_context:
        parts.append(f"## 用户明日日程\n{schedule_context}")
    else:
        parts.append("## 用户明日日程\n（用户未提供日程信息，请仅基于用户输入进行推演，不要虚构任何日程事件）")

    if current_event:
        parts.append(f"## 当前日程事件\n{current_event}")
        parts.append("请围绕这个即将发生的事件进行推演，推演用户的选择会产生什么后果。")

    if scenario:
        parts.append(f"## 当前抉择情景\n{scenario}")
    parts.append(f"## 用户的选择 / 自由输入\n{selected_option}")
    # 注入用户历史推演偏差（如果有诊断数据）
    # 这里预留接口，由 Task 2 的 prediction_quality 模块填充
    # 使用模块级的 USER_DIAGNOSIS_CACHE
    if user_profile and user_profile.get("_diagnosis"):
        diagnosis = user_profile["_diagnosis"]
        bias_parts = []
        if diagnosis.get("prompt_adjustment"):
            bias_parts.append(diagnosis["prompt_adjustment"])
        if diagnosis.get("overall_accuracy") is not None:
            acc_pct = int(diagnosis["overall_accuracy"] * 100)
            bias_parts.append(f"该用户的历史推演准确率约为{acc_pct}%")
        if bias_parts:
            parts.append("## 历史推演偏差提示（请据此校准）\n" + "\n".join(bias_parts))

    parts.append(
        "请基于以上日程与情境，针对用户的具体输入做情境化的三段式推演。"
        "务必紧扣输入字面内容，避免使用与输入无关的通用模板。"
        "请结合用户的个人信息（年级、专业、性格、人生目标）进行个性化推演。"
        "输出格式严格遵循系统提示，不要遗漏 ---ATTRIBUTES--- 和 ---OPTIONS--- 两个部分。"
    )

    # 注入今日日程冲突信息（通过 schedule_conflicts 参数传入）
    _conflicts = (user_profile or {}).get("_schedule_conflicts", [])
    if _conflicts:
        conflict_lines = ["## 今日日程冲突提醒"]
        for _c in _conflicts:
            if isinstance(_c, dict):
                _desc = _c.get("description", "")
                _pri = _c.get("priority", "中")
                _opts = _c.get("options", [])
            else:
                _desc = getattr(_c, "description", "")
                _pri = getattr(_c, "priority", "中")
                _opts = getattr(_c, "options", [])
            pri_label = {
                "high": "高", "medium": "中", "low": "低"
            }.get(_pri, _pri)
            line = f"- {_desc}（优先级：{pri_label}）"
            if _opts:
                line += f"\n  建议选项: {', '.join(_opts[:3])}"
            conflict_lines.append(line)
        parts.append("\n".join(conflict_lines))

    return "\n\n".join(parts)


def _clean_assistant_content(text: str) -> str:
    """Strip ATTRIBUTES / OPTIONS sections from a previous assistant message.

    历史中的 assistant 消息可能含有 ---ATTRIBUTES--- 与 ---OPTIONS--- 段落，
    传给 LLM 作为上下文时只保留叙事文本。
    """
    if not text:
        return ""
    cleaned = text
    if ATTR_SEPARATOR in cleaned:
        cleaned, _, _ = cleaned.partition(ATTR_SEPARATOR)
    if OPTIONS_SEPARATOR in cleaned:
        cleaned, _, _ = cleaned.partition(OPTIONS_SEPARATOR)
    return cleaned.strip()


def _build_history_messages(
    conversation_history: Optional[list],
    max_turns: int = 10,
) -> list:
    """Convert frontend conversation_history into LLM chat messages.

    - 仅保留 role 为 user / assistant 的条目。
    - 兼容前端可能使用的 'ai' / 'type' 字段。
    - assistant 内容会清理掉 ---ATTRIBUTES--- / ---OPTIONS--- 段。
    """
    if not conversation_history:
        return []

    messages: list = []
    for turn in conversation_history[-max_turns:]:
        if not isinstance(turn, dict):
            continue
        role = turn.get("role") or turn.get("type") or ""
        if role == "ai":
            role = "assistant"
        if role not in ("user", "assistant"):
            continue
        content = (turn.get("content") or "").strip()
        if not content:
            continue
        if role == "assistant":
            content = _clean_assistant_content(content)
            if not content:
                continue
        messages.append({"role": role, "content": content})
    return messages


def _fallback_attribute_changes(selected_option: str) -> Dict[str, int]:
    """Fallback when JSON parsing fails: try to match an action label, otherwise zeros."""
    text = (selected_option or "").lower()
    matched: Dict[str, int] = {}
    for label, effects in ACTION_EFFECTS.items():
        # try to match label keyword in selected_option
        keyword = label.replace("_", "")
        if label in text or keyword in text:
            matched = {k: int(v) for k, v in effects.items()}
            break

    result = {k: 0 for k in DEFAULT_ATTR_KEYS}
    result.update({k: int(v) for k, v in matched.items() if k in result})
    return result


def _parse_llm_output(
    raw: str, selected_option: str
) -> Tuple[str, Dict[str, int], list]:
    """Split narrative + JSON attribute changes + options from raw LLM output.

    Returns (narrative, attribute_changes, options). Falls back gracefully on errors.
    """
    if not raw:
        return "", _fallback_attribute_changes(selected_option), []

    if ATTR_SEPARATOR in raw:
        narrative_part, _, rest = raw.partition(ATTR_SEPARATOR)
    else:
        narrative_part, rest = raw, ""

    # Split attribute and options sections
    if OPTIONS_SEPARATOR in rest:
        attr_part, _, options_part = rest.partition(OPTIONS_SEPARATOR)
    else:
        attr_part, options_part = rest, ""

    narrative = narrative_part.strip()
    attribute_changes = _fallback_attribute_changes(selected_option)
    options: list = []

    if attr_part:
        # Attempt to extract first JSON object from attr_part
        match = re.search(r"\{.*?\}", attr_part, re.DOTALL)
        if match:
            try:
                parsed = json.loads(match.group(0))
                if isinstance(parsed, dict):
                    cleaned: Dict[str, int] = {k: 0 for k in DEFAULT_ATTR_KEYS}
                    for k in DEFAULT_ATTR_KEYS:
                        v = parsed.get(k, 0)
                        try:
                            cleaned[k] = int(v)
                        except (TypeError, ValueError):
                            cleaned[k] = 0
                    attribute_changes = cleaned
            except json.JSONDecodeError:
                pass

    if options_part:
        match = re.search(r"\[.*\]", options_part, re.DOTALL)
        if match:
            try:
                parsed_opts = json.loads(match.group(0))
                if isinstance(parsed_opts, list):
                    # 兼容新旧格式
                    options = []
                    for x in parsed_opts[:4]:
                        if isinstance(x, dict):
                            options.append(x)  # {"text": "...", "hint": "..."}
                        elif isinstance(x, str) and x.strip():
                            options.append({"text": x.strip(), "hint": ""})
            except json.JSONDecodeError:
                pass

    return narrative, attribute_changes, options


def _validate_attributes(
    attribute_changes: Dict[str, int],
    selected_option: str
) -> Tuple[Dict[str, int], str]:
    """Validate and normalize attribute changes from LLM output.

    Returns:
        Tuple of (validated_attributes, confidence_level)
    """
    confidence = "medium"
    validated = {}

    # 1. 裁切到 [-10, +10] 范围
    for key in DEFAULT_ATTR_KEYS:
        val = attribute_changes.get(key, 0)
        validated[key] = max(-10, min(10, int(val)))

    # 2. 检测全零输出（可能是LLM解析失败）
    if all(v == 0 for v in validated.values()):
        confidence = "low"

    # 3. 逻辑一致性检查
    option_lower = (selected_option or "").lower()

    # 学习相关选择，学术力不应为负
    study_keywords = ["学习", "复习", "写作业", "看书", "刷题", "上课", "考试"]
    if any(kw in option_lower for kw in study_keywords):
        if validated.get("academic", 0) < 0:
            confidence = "low"  # 标记异常但不强制修改（保留LLM判断）

    # 社交相关选择，社交力不应为负
    social_keywords = ["聚餐", "聚会", "社交", "朋友", "社团"]
    if any(kw in option_lower for kw in social_keywords):
        if validated.get("social", 0) < 0:
            confidence = "low"

    # 休息相关选择，精力不应为负
    rest_keywords = ["睡觉", "休息", "早睡", "午睡"]
    if any(kw in option_lower for kw in rest_keywords):
        if validated.get("energy", 0) < 0:
            confidence = "low"

    return validated, confidence


async def _compute_global_stats(scenario: str, selected_option: str) -> Tuple[float, float]:
    """Compute global_choice_rate and regret_rate dynamically from MongoDB.

    - global_choice_rate: fraction of records that match (scenario, selected_option)
      relative to all records in the same scenario. 0.5 default when no data.
    - regret_rate: fraction of records (with same scenario/option) that were
      flagged as pre_regret_intervened. 0.0 default when no data.
    """
    same_scenario_count = await simulations_col.count_documents({"scenario": scenario})
    if same_scenario_count == 0:
        return 0.5, 0.0

    same_option_count = await simulations_col.count_documents(
        {"scenario": scenario, "selected_option": selected_option}
    )
    choice_rate = same_option_count / same_scenario_count

    if same_option_count > 0:
        regret_count = await simulations_col.count_documents(
            {"scenario": scenario, "selected_option": selected_option, "pre_regret_intervened": True}
        )
        regret_rate = regret_count / same_option_count
    else:
        regret_rate = 0.0

    return round(choice_rate, 2), round(regret_rate, 2)


async def generate_simulation_stream(
    user_id: str,
    schedule_id: str,
    scenario: str,
    selected_option: str,
    schedule_context: str = "",
    user_profile: Optional[Dict[str, Any]] = None,
    current_event: Optional[str] = None,
    conversation_history: Optional[list] = None,
) -> AsyncIterator[dict]:
    """Generate simulation with streaming events."""

    # 注入历史诊断数据到 user_profile（供 _build_user_prompt 使用）
    if user_id in USER_DIAGNOSIS_CACHE:
        if user_profile is None:
            user_profile = {}
        user_profile["_diagnosis"] = USER_DIAGNOSIS_CACHE[user_id]

    # 注入 user_id 供 _build_user_prompt 查询日程冲突
    if user_profile is None:
        user_profile = {}
    user_profile["_user_id"] = user_id

    user_prompt = _build_user_prompt(
        scenario,
        selected_option,
        schedule_context,
        user_profile,
        current_event=current_event,
    )

    # 构建 LLM messages：system + 历史对话(最多10轮) + 当前用户请求
    llm_messages: list = [
        {"role": "system", "content": SIMULATION_SYSTEM_PROMPT}
    ]
    llm_messages.extend(_build_history_messages(conversation_history, max_turns=10))
    llm_messages.append({"role": "user", "content": user_prompt})

    # Stream narrative chunks; only the part BEFORE the separator is forwarded
    raw_text = ""
    forwarded_text = ""
    separator_seen = False

    try:
        async for chunk in llm_client.generate_stream(messages=llm_messages):
            raw_text += chunk
            if separator_seen:
                continue

            if ATTR_SEPARATOR in raw_text:
                # The separator just appeared in this chunk; forward only the
                # narrative slice and stop forwarding further chunks.
                narrative_so_far, _, _ = raw_text.partition(ATTR_SEPARATOR)
                pending = narrative_so_far[len(forwarded_text):]
                separator_seen = True
                if pending:
                    forwarded_text += pending
                    yield {
                        "event": "narrative",
                        "data": json.dumps({"text": pending, "confidence": "medium"}),
                    }
            else:
                forwarded_text += chunk
                yield {
                    "event": "narrative",
                    "data": json.dumps({"text": chunk, "confidence": "medium"}),
                }
    except Exception as exc:  # pragma: no cover - network/LLM safety net
        err_msg = f"[推演异常] {exc}"
        raw_text = raw_text or err_msg
        yield {
            "event": "narrative",
            "data": json.dumps({"text": err_msg, "confidence": "low"}),
        }

    # Parse final narrative + attribute changes + options
    narrative_text, attribute_changes, options = _parse_llm_output(
        raw_text, selected_option
    )

    # Validate attributes
    attribute_changes, attr_confidence = _validate_attributes(attribute_changes, selected_option)

    # 幻觉检测标记
    hallucination_engine = HallucinationMiddleware()
    uncertain_marks: list = []
    if attr_confidence in ("low", "medium"):
        marked_narrative, uncertain_sentences = hallucination_engine.mark_uncertain_sentences(
            narrative=narrative_text,
            confidence_level=attr_confidence,
        )
        narrative_text = marked_narrative
        uncertain_marks = uncertain_sentences

    if not narrative_text:
        narrative_text = forwarded_text.strip() or "[模拟推演] 暂无叙事内容。"

    choice_rate, regret_rate = await _compute_global_stats(scenario, selected_option)

    # 发送幻觉标记事件（如果有标记）
    if uncertain_marks:
        yield {
            "event": "narrative",
            "data": json.dumps({
                "text": "",
                "confidence": attr_confidence,
                "hallucination_marks": uncertain_marks,
            }),
        }

    yield {
        "event": "stats",
        "data": json.dumps({
            "attribute_changes": attribute_changes,
            "global_choice_rate": choice_rate,
            "regret_rate": regret_rate,
            "hallucination_marks": uncertain_marks,
        }),
    }

    # Quick-reply options from the LLM (for the conversational simulation loop)
    if options:
        yield {
            "event": "options",
            "data": json.dumps({"options": options}, ensure_ascii=False),
        }

    # Pre-regret hint when the historical regret rate is non-trivial
    if regret_rate >= 0.3:
        yield {
            "event": "pre_regret",
            "data": json.dumps({
                "regret_rate": regret_rate,
                "main_reason": "历史数据显示该选择常被反悔",
                "can_change": True,
            }),
        }

    simulation_id = f"sim_{user_id}_{datetime.now().timestamp()}"

    sim_doc = {
        "_id": simulation_id,
        "id": simulation_id,
        "user_id": user_id,
        "schedule_id": schedule_id,
        "scenario": scenario,
        "selected_option": selected_option,
        "sim_result": {
            "narrative": narrative_text,
            "confidence_level": attr_confidence,
            "marked_uncertain": uncertain_marks,
            "attribute_changes": attribute_changes,
            "global_stats": {
                "choice_rate": choice_rate,
                "regret_rate": regret_rate,
            },
        },
        "pre_regret_intervened": False,
        "intervention_shown": regret_rate >= 0.3,
        "intervention_response": None,
        "intervention_message": f"历史数据显示该选择的后悔率为{int(regret_rate*100)}%" if regret_rate >= 0.3 else "",
    }
    await simulations_col.replace_one({"_id": simulation_id}, sim_doc, upsert=True)

    # 将属性变化同步到用户文档
    if attribute_changes:
        inc_update = {}
        for attr_key, delta in attribute_changes.items():
            if isinstance(delta, (int, float)) and delta != 0:
                inc_update[f"attributes.{attr_key}"] = delta
        if inc_update:
            await users_col.update_one(
                {"username": user_id},
                {"$inc": inc_update}
            )

    yield {
        "event": "done",
        "data": json.dumps({"simulation_id": simulation_id}),
    }


@router.post("/start")
async def start_simulation(
    sim_data: SimulationCreate,
    current_user: User = Depends(get_current_user),
):
    """Start a new simulation with streaming response."""
    user_id = current_user.username

    # 优先使用 scenario_description（前端传入的真实情景描述），
    # 退化到 scenario_id（兼容旧调用）
    scenario = sim_data.scenario_description or sim_data.scenario_id
    schedule_context = sim_data.schedule_context or ""

    # 取最新的用户 profile（从 MongoDB 读取）
    from ...db import users_col, schedules_col
    user_profile: Optional[Dict[str, Any]] = None
    user_doc = await users_col.find_one({"_id": user_id})
    if user_doc and user_doc.get("profile"):
        user_profile = user_doc["profile"]
    elif current_user.profile is not None:
        try:
            user_profile = current_user.profile.dict()
        except AttributeError:
            user_profile = (
                current_user.profile
                if isinstance(current_user.profile, dict)
                else None
            )

    # 注入今日日程冲突信息
    from datetime import date as _date_cls
    _today_str = _date_cls.today().isoformat()
    _schedule_key = f"{user_id}_{_today_str}"
    _schedule_doc = await schedules_col.find_one({"_id": _schedule_key})
    if _schedule_doc:
        _conflicts = _schedule_doc.get("core_conflicts", [])
        if user_profile is None:
            user_profile = {}
        user_profile["_schedule_conflicts"] = _conflicts

    async def event_generator():
        async for event in generate_simulation_stream(
            user_id=user_id,
            schedule_id=sim_data.schedule_id,
            scenario=scenario,
            selected_option=sim_data.option_selected,
            schedule_context=schedule_context,
            user_profile=user_profile,
            current_event=sim_data.current_event,
            conversation_history=sim_data.conversation_history or [],
        ):
            yield event

    return EventSourceResponse(event_generator())


@router.get("/{simulation_id}", response_model=SimulationResponse)
async def get_simulation(
    simulation_id: str,
    current_user: User = Depends(get_current_user),
):
    """Get simulation by ID."""
    sim_data = await simulations_col.find_one({"_id": simulation_id})
    if not sim_data:
        raise HTTPException(status_code=404, detail="Simulation not found")

    return SimulationResponse(
        id=sim_data["id"],
        scenario=sim_data["scenario"],
        selected_option=sim_data["selected_option"],
        sim_result=SimResult(**sim_data["sim_result"]),
        pre_regret_intervened=sim_data["pre_regret_intervened"],
    )


@router.get("/history")
async def get_simulation_history(
    limit: int = 10,
    current_user: User = Depends(get_current_user),
):
    """Get user's simulation history."""
    user_id = current_user.username
    cursor = simulations_col.find(
        {"user_id": user_id},
        {"_id": 1, "scenario": 1, "selected_option": 1},
    ).sort("_id", -1).limit(limit)
    docs = await cursor.to_list(length=limit)
    user_sims = [
        {"id": doc["_id"], "scenario": doc.get("scenario"), "selected_option": doc.get("selected_option")}
        for doc in docs
    ]
    total = await simulations_col.count_documents({"user_id": user_id})

    return {
        "simulations": user_sims,
        "total": total,
    }


class InterventionResponseData(BaseModel):
    """Body for recording intervention response."""
    response: str  # "accepted" | "ignored" | "changed_mind"


@router.post("/{simulation_id}/intervention_response")
async def record_intervention_response(
    simulation_id: str,
    data: InterventionResponseData,
    current_user: User = Depends(get_current_user),
):
    """Record user's response to a pre-regret intervention."""
    sim_data = await simulations_col.find_one({"_id": simulation_id})
    if not sim_data:
        raise HTTPException(status_code=404, detail="Simulation not found")

    if sim_data.get("user_id") != current_user.username:
        raise HTTPException(status_code=403, detail="Access denied")

    valid_responses = {"accepted", "ignored", "changed_mind"}
    if data.response not in valid_responses:
        raise HTTPException(status_code=400, detail=f"response must be one of: {valid_responses}")

    await simulations_col.update_one(
        {"_id": simulation_id},
        {"$set": {"intervention_response": data.response, "intervention_shown": True}},
    )

    return {
        "message": "干预响应已记录",
        "simulation_id": simulation_id,
        "response": data.response,
    }
