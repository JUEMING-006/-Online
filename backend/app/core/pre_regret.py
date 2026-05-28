"""Pre-regret intervention engine.

This module handles the pre-regret intervention logic - warning users
before they make choices that historically lead to regret.
"""

from datetime import datetime, timedelta
from typing import Dict, Optional, List, Tuple
from collections import defaultdict
import math

from ..models.user import PersonalModel, RegretRecord


# Scene tag keywords mapping
SCENE_TAG_KEYWORDS = {
    "时间管理": ["熬夜", "早起", "通宵", "学习", "复习", "赶作业", "deadline"],
    "社交冲突": ["聚餐", "社团", "朋友", "社交", "聚会", "会面"],
    "学业压力": ["考试", "复习", "作业", "论文", "答辩", "上课"],
    "消费决策": ["购物", "消费", "花钱", "兼职", "省钱", "外卖"],
    "情感纠结": ["恋爱", "表白", "约会", "分手", "情感"],
    "健康问题": ["运动", "健身", "休息", "睡眠", "饮食", "减肥"],
    "职业发展": ["实习", "面试", "工作", "求职", "考研", "保研"],
}

# Regret threshold for intervention
REGRET_INTERVENTION_THRESHOLD = 0.6  # 60%后悔率触发干预

# Minimum samples before triggering personalized intervention
MIN_SAMPLES_FOR_PERSONALIZATION = 3


class PreRegretEngine:
    """Engine for pre-regret intervention."""

    def __init__(self):
        self.scene_keywords = SCENE_TAG_KEYWORDS
        self.threshold = REGRET_INTERVENTION_THRESHOLD
        self.min_samples = MIN_SAMPLES_FOR_PERSONALIZATION
        self._regret_cache: Dict[str, List[RegretRecord]] = defaultdict(list)
        self._choice_stats: Dict[str, Dict[str, Dict[str, int]]] = defaultdict(
            lambda: defaultdict(lambda: {"total": 0, "regret": 0})
        )

    def tag_scene(self, scenario_text: str, choice_text: str) -> str:
        """Identify the scene tag for a scenario.

        Args:
            scenario_text: The scenario description
            choice_text: The choice description

        Returns:
            Scene tag string
        """
        combined_text = (scenario_text + " " + choice_text).lower()

        best_match = "其他"
        best_score = 0

        for tag, keywords in self.scene_keywords.items():
            score = sum(1 for kw in keywords if kw in combined_text)
            if score > best_score:
                best_score = score
                best_match = tag

        return best_match

    def calculate_regret_rate(
        self,
        scene_tag: str,
        choice: str,
        use_personal: bool = True,
        personal_model: Optional[PersonalModel] = None
    ) -> Tuple[float, Dict[str, float]]:
        """Calculate regret rate for a choice.

        Args:
            scene_tag: The scene tag
            choice: The choice description
            use_personal: Whether to use personal history
            personal_model: User's personal model

        Returns:
            Tuple of (regret_rate, regret_reasons)
        """
        # Get global stats
        global_rate = self._get_global_regret_rate(scene_tag, choice)
        regret_reasons = self._get_regret_reasons(scene_tag, choice)

        # Get personal stats if available and enabled
        personal_rate = 0.0
        if use_personal and personal_model and personal_model.regret_history:
            personal_rate = self._get_personal_regret_rate(scene_tag, choice, personal_model)

        # Combined rate (personal weighted more if sufficient history)
        if personal_rate > 0 and use_personal:
            samples = len([r for r in personal_model.regret_history if r.scene_tag == scene_tag])
            if samples >= self.min_samples:
                # Personal rate weighted higher
                combined_rate = personal_rate * 0.7 + global_rate * 0.3
            else:
                combined_rate = personal_rate * 0.3 + global_rate * 0.7
        else:
            combined_rate = global_rate

        return combined_rate, regret_reasons

    def should_intervene(
        self,
        scene_tag: str,
        choice: str,
        personal_model: Optional[PersonalModel] = None
    ) -> Tuple[bool, str, float]:
        """Determine if we should intervene with pre-regret warning.

        Args:
            scene_tag: Scene tag
            choice: The choice to evaluate
            personal_model: User's personal model

        Returns:
            Tuple of (should_intervene, main_reason, regret_rate)
        """
        regret_rate, reasons = self.calculate_regret_rate(
            scene_tag, choice, personal_model=personal_model
        )

        should_intervene = regret_rate >= self.threshold

        # Get main reason
        main_reason = ""
        if reasons:
            main_reason = max(reasons.items(), key=lambda x: x[1])[0]

        return should_intervene, main_reason, regret_rate

    def get_intervention_message(
        self,
        scene_tag: str,
        choice: str,
        regret_rate: float,
        main_reason: str,
        personal_history: Optional[List[RegretRecord]] = None
    ) -> str:
        """Generate intervention warning message.

        Args:
            scene_tag: Scene tag
            choice: The choice description
            regret_rate: Calculated regret rate
            main_reason: Main reason for regret
            personal_history: User's personal history count

        Returns:
            Intervention message string
        """
        # Format regret rate as percentage
        rate_percent = int(regret_rate * 100)

        # Build message
        msg = f"⚠️ 系统提示：当前选择「{choice}」的历史后悔率为 {rate_percent}%"

        if main_reason:
            msg += f"\n主要后悔原因：{main_reason}"

        if personal_history:
            count = len([r for r in personal_history if r.scene_tag == scene_tag])
            if count > 0:
                msg += f"\n📊 你个人在【{scene_tag}】场景下已有 {count} 次记录"

        msg += f"\n\n你可以：\n1. 保持当前选择\n2. 更换为其他选项\n3. 添加备注意愿"

        return msg

    def record_regret(
        self,
        user_id: str,
        scene_tag: str,
        choice: str,
        regret_level: float,
        timestamp: Optional[datetime] = None
    ) -> None:
        """Record a regret event for future reference.

        Args:
            user_id: User identifier
            scene_tag: Scene tag
            choice: The choice made
            regret_level: Level of regret (0-1)
            timestamp: Event timestamp
        """
        if timestamp is None:
            timestamp = datetime.utcnow()

        record = RegretRecord(
            scene_tag=scene_tag,
            choice=choice,
            regret_level=regret_level,
            timestamp=timestamp
        )

        # Update personal cache
        cache_key = f"{user_id}:{scene_tag}"
        self._regret_cache[cache_key].append(record)

        # Update global stats
        stats_key = f"{scene_tag}:{choice}"
        self._choice_stats[scene_tag][choice]["total"] += 1
        if regret_level >= 0.5:
            self._choice_stats[scene_tag][choice]["regret"] += 1

    def _get_global_regret_rate(self, scene_tag: str, choice: str) -> float:
        """Get global regret rate from stats.

        Args:
            scene_tag: Scene tag
            choice: Choice description

        Returns:
            Regret rate (0-1)
        """
        if scene_tag not in self._choice_stats:
            return 0.3  # Default moderate regret rate

        if choice not in self._choice_stats[scene_tag]:
            return 0.3

        stats = self._choice_stats[scene_tag][choice]
        if stats["total"] == 0:
            return 0.3

        return stats["regret"] / stats["total"]

    def _get_personal_regret_rate(
        self,
        scene_tag: str,
        choice: str,
        personal_model: PersonalModel
    ) -> float:
        """Get personal regret rate with decay.

        Args:
            scene_tag: Scene tag
            choice: Choice description
            personal_model: User's personal model

        Returns:
            Decayed regret rate (0-1)
        """
        # Filter relevant records
        relevant = [
            r for r in personal_model.regret_history
            if r.scene_tag == scene_tag
        ]

        if not relevant:
            return 0.0

        # Apply time decay (half-life 30 days)
        now = datetime.utcnow()
        weighted_sum = 0.0
        weight_sum = 0.0

        for record in relevant:
            days_old = (now - record.timestamp).days
            decay = math.exp(-0.023 * days_old)  # ln(2)/30 ≈ 0.023
            weight = decay

            weighted_sum += record.regret_level * weight
            weight_sum += weight

        if weight_sum == 0:
            return 0.0

        return weighted_sum / weight_sum

    def _get_regret_reasons(self, scene_tag: str, choice: str) -> Dict[str, float]:
        """Get common regret reasons for a scene/choice.

        Args:
            scene_tag: Scene tag
            choice: Choice description

        Returns:
            Dict of reason -> frequency
        """
        # This would be populated from actual data
        # Placeholder implementation
        default_reasons = {
            "第二天精力不济": 0.4,
            "影响学习进度": 0.3,
            "浪费时间和金钱": 0.2,
            "其他": 0.1
        }

        return default_reasons

    def get_behavior_patterns(self, user_id: str, scene_tag: str) -> Dict[str, float]:
        """Analyze user's behavior patterns for a scene.

        Args:
            user_id: User identifier
            scene_tag: Scene tag

        Returns:
            Dict of behavior pattern -> probability
        """
        cache_key = f"{user_id}:{scene_tag}"
        records = self._regret_cache.get(cache_key, [])

        if len(records) < 2:
            return {}

        # Analyze choice patterns
        pattern_counts = defaultdict(int)
        total = 0

        for record in records:
            pattern_counts[record.choice] += 1
            total += 1

        return {
            choice: count / total
            for choice, count in pattern_counts.items()
        }