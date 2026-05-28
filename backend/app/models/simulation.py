"""Simulation data model."""

from datetime import datetime
from typing import Optional, List, Dict
from pydantic import BaseModel, Field


class SimResult(BaseModel):
    """Simulation result."""
    narrative: str = ""
    confidence_level: str = "medium"  # high, medium, low
    marked_uncertain: List[str] = []
    attribute_changes: Dict[str, float] = {}
    global_stats: Dict[str, float] = {}


class Simulation(BaseModel):
    """Simulation model."""
    id: Optional[str] = Field(None, alias="_id")
    user_id: str
    schedule_id: str
    scenario: str = ""
    selected_option: str = ""
    initial_choice: Optional[str] = None
    sim_result: SimResult = Field(default_factory=SimResult)
    pre_regret_intervened: bool = False
    created_at: datetime = Field(default_factory=datetime.utcnow)


class SimulationCreate(BaseModel):
    """Schema for creating simulation."""
    schedule_id: str
    scenario_id: str = ""
    option_selected: str
    # 可选的富上下文：让 LLM 真正基于用户的具体情境推演
    scenario_description: Optional[str] = None
    schedule_context: Optional[str] = None
    # 对话式逐事件推演所需的额外上下文
    current_event: Optional[str] = None
    conversation_history: List[Dict] = []
    intervention_response: Optional[str] = None  # "accepted" | "ignored" | "changed_mind"


class SimulationResponse(BaseModel):
    """Simulation response schema."""
    id: str
    scenario: str
    selected_option: str
    sim_result: SimResult
    pre_regret_intervened: bool