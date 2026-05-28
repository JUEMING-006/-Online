"""Meta-learning weight adjustment module."""

from datetime import datetime, timedelta
from typing import Dict, List, Optional, Tuple
from collections import defaultdict
import math

from ..models.user import PersonalModel, RegretRecord


class MetaLearning:
    """Meta-learning for personal model weight adjustment."""

    def __init__(self):
        self.half_life_days = 30
        self.min_weight_threshold = 0.1
        self.pattern_confirmation_threshold = 2  # Consecutive same regret

    def analyze_regret_patterns(
        self,
        regret_history: List[RegretRecord]
    ) -> Dict[str, Dict[str, float]]:
        """Analyze regret patterns from history.

        Args:
            regret_history: User's regret history

        Returns:
            Dict of scene_tag -> {pattern: weight}
        """
        patterns = defaultdict(lambda: defaultdict(float))
        scene_regrets = defaultdict(list)

        # Group by scene
        for record in regret_history:
            scene_regrets[record.scene_tag].append(record)

        # Analyze each scene
        for scene_tag, records in scene_regrets.items():
            if not records:
                continue

            # Sort by timestamp
            sorted_records = sorted(records, key=lambda r: r.timestamp)

            # Find consecutive patterns
            consecutive_same = 1
            for i in range(1, len(sorted_records)):
                if sorted_records[i].choice == sorted_records[i-1].choice:
                    consecutive_same += 1
                    if consecutive_same >= self.pattern_confirmation_threshold:
                        # Weight increases with consecutive count
                        weight = min(1.0, 0.3 + 0.2 * consecutive_same)
                        patterns[scene_tag][sorted_records[i].choice] = weight
                else:
                    consecutive_same = 1

        return dict(patterns)

    def generate_personalized_hint(
        self,
        scene_tag: str,
        choice: str,
        personal_model: PersonalModel
    ) -> Optional[str]:
        """Generate personalized hint based on user's history.

        Args:
            scene_tag: Current scene tag
            choice: Current choice
            personal_model: User's personal model

        Returns:
            Personalized hint string or None
        """
        patterns = self.analyze_regret_patterns(personal_model.regret_history)

        if scene_tag not in patterns:
            return None

        if choice not in patterns[scene_tag]:
            return None

        weight = patterns[scene_tag][choice]

        # Generate hint based on weight
        if weight >= 0.8:
            return (
                f"⚠️ 历史记录显示：你在【{scene_tag}】场景下选择「{choice}」后"
                f"多次后悔（连续{self.pattern_confirmation_threshold}+次），请慎重考虑。"
            )
        elif weight >= 0.5:
            return (
                f"📊 数据参考：你在【{scene_tag}】场景下选择「{choice}」后有过后悔记录，"
                "建议权衡利弊后决定。"
            )

        return None

    def calculate_decay_weight(self, record_timestamp: datetime) -> float:
        """Calculate decay weight for a record.

        Args:
            record_timestamp: When the record was created

        Returns:
            Decay weight (0-1)
        """
        days_old = (datetime.utcnow() - record_timestamp).days
        decay = math.exp(-0.693 * days_old / self.half_life_days)  # ln(2) ≈ 0.693
        return max(self.min_weight_threshold, decay)

    def adjust_attribute_weights(
        self,
        base_weights: Dict[str, float],
        personal_model: PersonalModel,
        scene_tag: str
    ) -> Dict[str, float]:
        """Adjust attribute impact weights based on personal history.

        Args:
            base_weights: Base attribute weights
            personal_model: User's personal model
            scene_tag: Current scene tag

        Returns:
            Adjusted weights
        """
        # Get relevant history with decay
        relevant_records = [
            r for r in personal_model.regret_history
            if r.scene_tag == scene_tag
        ]

        if not relevant_records:
            return base_weights

        # Calculate weighted regret level for each attribute type
        adjustment_factors = defaultdict(float)

        for record in relevant_records:
            weight = self.calculate_decay_weight(record.timestamp)
            regret_level = record.regret_level * weight

            # Map scene to affected attributes
            attr_mapping = {
                "时间管理": ["energy", "academic"],
                "社交冲突": ["social", "emotion"],
                "学业压力": ["academic", "energy"],
                "消费决策": ["wealth", "emotion"],
                "情感纠结": ["emotion", "social"],
                "健康问题": ["energy", "emotion"],
                "职业发展": ["wealth", "social"]
            }

            affected_attrs = attr_mapping.get(scene_tag, ["emotion"])
            for attr in affected_attrs:
                adjustment_factors[attr] += regret_level * weight

        # Normalize and apply adjustments
        max_adjustment = max(adjustment_factors.values()) if adjustment_factors else 1.0

        adjusted = base_weights.copy()
        for attr, factor in adjustment_factors.items():
            normalized_factor = factor / max_adjustment
            # Reduce weight if user tends to regret this attribute being affected
            if attr in adjusted:
                adjusted[attr] *= (1 - 0.3 * normalized_factor)

        return adjusted

    def get_cold_start_context(
        self,
        user_profile: Dict,
        similar_users_stats: Dict[str, float]
    ) -> str:
        """Generate cold start context from similar users.

        Args:
            user_profile: User's profile
            similar_users_stats: Stats from similar users

        Returns:
            Context string for prompts
        """
        grade = user_profile.get("grade", "")
        major = user_profile.get("major", "")

        context = "【同参考数据】"
        if similar_users_stats:
            top_regret_scene = max(
                similar_users_stats.items(),
                key=lambda x: x[1]
            )[0] if similar_users_stats else None

            if top_regret_scene:
                context += (
                    f"基于{grade}{major}同学的统计数据，"
                    f"在【{top_regret_scene}】场景下选择需谨慎。"
                )
            else:
                context += "当前暂无同群体数据参考。"

        return context