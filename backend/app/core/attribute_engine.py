"""Six-dimensional attribute calculation engine.

This module handles the calculation and conservation of user attributes.
Attributes: academic, social, energy, wealth, deviation, emotion
"""

from typing import Dict, Optional, Tuple
from datetime import datetime, timedelta
import math

from ..models.user import Attributes


# Action effects lookup table
ACTION_EFFECTS = {
    "stay_up_study": {
        "academic": 3,
        "energy": -5,
        "emotion": -2
    },
    "skip_meal": {
        "wealth": 2,
        "energy": -2,
        "emotion": -1
    },
    "exercise": {
        "energy": 1,
        "emotion": 2,
        "academic": -1
    },
    "social_activity": {
        "social": 3,
        "energy": -2,
        "wealth": -3,
        "emotion": 2
    },
    "party": {
        "social": 4,
        "energy": -4,
        "wealth": -8,
        "emotion": 3
    },
    "study_group": {
        "academic": 2,
        "social": 2,
        "energy": -2
    },
    "part_time_job": {
        "wealth": 10,
        "energy": -3,
        "social": -1
    },
    "game_all_night": {
        "energy": -6,
        "emotion": -3,
        "academic": -2
    },
    "early_sleep": {
        "energy": 5,
        "emotion": 2
    },
    "meeting": {
        "social": 2,
        "energy": -2,
        "academic": -1
    },
    "exam": {
        "academic": 0,  # Will be adjusted based on performance
        "energy": -4,
        "emotion": -3
    },
    "class": {
        "academic": 2,
        "energy": -2
    },
    "club_activity": {
        "social": 3,
        "energy": -3,
        "emotion": 2
    }
}

# Attribute decay rules (per day)
NATURAL_DECAY = {
    "energy": 0,  # Decay handled by sleep calculation
    "emotion": 0,
    "academic": -0.2,  # Continuous no-study penalty
    "social": -0.1,  # Continuous no-social penalty
    "wealth": 0,  # Only through events
    "deviation": 0
}

# Bankruptcy protection thresholds
PROTECTION_THRESHOLDS = {
    "energy": 20,
    "emotion": 15,
    "wealth": 0
}


class AttributeEngine:
    """Engine for calculating and updating user attributes."""

    def __init__(self):
        self.action_effects = ACTION_EFFECTS
        self.natural_decay = NATURAL_DECAY
        self.thresholds = PROTECTION_THRESHOLDS

    def apply_action(
        self,
        current: Attributes,
        action_label: str,
        **kwargs
    ) -> Attributes:
        """Apply an action's effect to current attributes.

        Args:
            current: Current attribute values
            action_label: The identified action type
            **kwargs: Additional parameters like study_hours, etc.

        Returns:
            New Attributes after applying the action
        """
        # Get base effects
        effects = self.action_effects.get(action_label, {})

        # Calculate new values
        new_attrs = Attributes(
            academic=current.academic + effects.get("academic", 0),
            social=current.social + effects.get("social", 0),
            energy=max(0, current.energy + effects.get("energy", 0)),
            wealth=current.wealth + effects.get("wealth", 0),
            deviation=current.deviation + effects.get("deviation", 0),
            emotion=max(0, current.emotion + effects.get("emotion", 0))
        )

        # Apply bankruptcy protection
        new_attrs = self._apply_protection(new_attrs)

        return new_attrs

    def calculate_sleep_effect(
        self,
        current: Attributes,
        sleep_hours: float,
        quality: str = "normal"
    ) -> Attributes:
        """Calculate attribute changes from sleep.

        Args:
            current: Current attributes
            sleep_hours: Hours of sleep
            quality: "good", "normal", "poor"

        Returns:
            New Attributes after sleep
        """
        energy_change = 0

        if sleep_hours >= 7:
            energy_change = 3
        elif sleep_hours >= 5:
            energy_change = 1
        elif sleep_hours >= 3:
            energy_change = -1
        else:
            energy_change = -3

        if quality == "good":
            energy_change += 1
        elif quality == "poor":
            energy_change -= 1

        return Attributes(
            academic=current.academic,
            social=current.social,
            energy=min(100, max(0, current.energy + energy_change)),
            wealth=current.wealth,
            deviation=current.deviation,
            emotion=current.emotion
        )

    def apply_daily_decay(self, current: Attributes, consecutive_no_study: int = 0, consecutive_no_social: int = 0) -> Attributes:
        """Apply natural daily decay to attributes.

        Args:
            current: Current attributes
            consecutive_no_study: Days without any study
            consecutive_no_social: Days without any social activity

        Returns:
            New Attributes after decay
        """
        academic_decay = 0
        if consecutive_no_study >= 3:
            academic_decay = self.natural_decay["academic"] * consecutive_no_study

        social_decay = 0
        if consecutive_no_social >= 7:
            social_decay = self.natural_decay["social"] * (consecutive_no_social - 6)

        return Attributes(
            academic=max(0, current.academic + academic_decay),
            social=max(0, current.social + social_decay),
            energy=current.energy,
            wealth=current.wealth,
            deviation=current.deviation,
            emotion=current.emotion
        )

    def calculate_deviation(
        self,
        current: Attributes,
        life_goal: str,
        choice_description: str
    ) -> Tuple[float, str]:
        """Calculate how much a choice deviates from life goal.

        Args:
            current: Current attributes
            life_goal: User's stated life goal
            choice_description: Description of the choice made

        Returns:
            Tuple of (deviation_score, explanation)
        """
        # Simplified deviation calculation
        # In production, this would use LLM to analyze alignment
        deviation_score = 0.0
        explanation = "选择与目标一致"

        # Placeholder logic - would be replaced with actual LLM analysis
        goal_keywords = {
            "学习": ["study", "academic", "成绩", "考研", "保研"],
            "社交": ["social", "friend", "人脉", "社团"],
            "工作": ["job", "intern", "career", "实习"],
            "健康": ["health", "exercise", "sleep"]
        }

        for goal, keywords in goal_keywords.items():
            if goal in life_goal.lower() if life_goal else False:
                # Check if choice aligns with goal
                if any(k in choice_description.lower() for k in keywords):
                    deviation_score -= 1  # Aligned, reduce deviation
                else:
                    deviation_score += 1  # Not aligned

        return max(-5, min(5, deviation_score)), explanation

    def _apply_protection(self, attrs: Attributes) -> Attributes:
        """Apply bankruptcy protection thresholds.

        Args:
            attrs: Attributes to protect

        Returns:
            Attributes with protection applied
        """
        # Energy protection
        if attrs.energy <= self.thresholds["energy"]:
            attrs.energy = self.thresholds["energy"]

        # Emotion protection
        if attrs.emotion <= self.thresholds["emotion"]:
            attrs.emotion = self.thresholds["emotion"]

        # Wealth protection
        if attrs.wealth <= self.thresholds["wealth"]:
            attrs.wealth = self.thresholds["wealth"]

        return attrs

    def get_protection_alerts(self, attrs: Attributes) -> Dict[str, str]:
        """Get warning messages for low attributes.

        Args:
            attrs: Current attributes

        Returns:
            Dict of warning messages keyed by attribute
        """
        alerts = {}

        if attrs.energy <= self.thresholds["energy"]:
            alerts["energy"] = "精力不足：已锁定高消耗选项"

        if attrs.emotion <= self.thresholds["emotion"]:
            alerts["emotion"] = "情绪低迷：已推送放松任务"

        if attrs.wealth <= self.thresholds["wealth"]:
            alerts["wealth"] = "财富告急：已禁用高消费选项"

        return alerts

    def calculate_change(
        self,
        old: Attributes,
        new: Attributes
    ) -> Dict[str, float]:
        """Calculate attribute changes between two states.

        Args:
            old: Old attributes
            new: New attributes

        Returns:
            Dict of changes {attribute: delta}
        """
        return {
            "academic": round(new.academic - old.academic, 2),
            "social": round(new.social - old.social, 2),
            "energy": round(new.energy - old.energy, 2),
            "wealth": round(new.wealth - old.wealth, 2),
            "deviation": round(new.deviation - old.deviation, 2),
            "emotion": round(new.emotion - old.emotion, 2)
        }