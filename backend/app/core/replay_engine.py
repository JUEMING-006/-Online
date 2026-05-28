"""Replay comparison engine for post-decision review.

This module handles comparing simulation results with reality,
calculating deviation, and updating models.
"""

from datetime import datetime
from typing import Dict, List, Optional, Tuple
from collections import defaultdict

from ..models.user import Attributes, PersonalModel, RegretRecord
from ..models.simulation import Simulation, SimResult
from ..models.review import Review, Reality


class ReplayEngine:
    """Engine for replay and comparison of simulation vs reality."""

    def __init__(self):
        self.deviation_thresholds = {
            "close": 0.2,       # <20% deviation = close
            "partial": 0.5,    # 20-50% = partial
            "different": 1.0   # >50% = different
        }

    def compare_attributes(
        self,
        simulated: Dict[str, float],
        actual: Dict[str, float]
    ) -> Dict[str, float]:
        """Compare simulated vs actual attribute changes.

        Args:
            simulated: Simulated attribute changes
            actual: Actual reported attribute changes

        Returns:
            Comparison results per attribute
        """
        comparison = {}

        for attr in ["academic", "social", "energy", "wealth", "deviation", "emotion"]:
            sim_val = simulated.get(attr, 0)
            actual_val = actual.get(attr, 0)

            if actual_val == 0 and sim_val == 0:
                comparison[attr] = 1.0  # Perfect match (both zero)
            elif actual_val == 0:
                comparison[attr] = 0.0  # Complete miss
            else:
                # Calculate accuracy ratio (1.0 = perfect, 0.0 = opposite)
                ratio = 1 - abs(sim_val - actual_val) / (abs(actual_val) + 0.1)
                comparison[attr] = max(0.0, min(1.0, ratio))

        return comparison

    def calculate_deviation_level(
        self,
        comparison: Dict[str, float]
    ) -> str:
        """Calculate overall deviation level from comparison.

        Args:
            comparison: Per-attribute comparison results

        Returns:
            Deviation level string
        """
        if not comparison:
            return "close"

        # Average accuracy across attributes
        avg_accuracy = sum(comparison.values()) / len(comparison)

        if avg_accuracy >= 1 - self.deviation_thresholds["close"]:
            return "close"
        elif avg_accuracy >= 1 - self.deviation_thresholds["partial"]:
            return "partial"
        else:
            return "different"

    def calculate_course_correction(
        self,
        old_attributes: Attributes,
        new_attributes: Attributes,
        review: Review
    ) -> float:
        """Calculate course correction score based on deviation.

        Args:
            old_attributes: Attributes before simulation
            new_attributes: Attributes after reality
            review: The review record

        Returns:
            Course correction score (1-10)
        """
        # Base score from deviation level
        deviation_map = {"close": 8, "partial": 5, "different": 2}
        base_score = deviation_map.get(review.reality.deviation_level, 5)

        # Adjust based on emotion tag
        emotion_adjustments = {
            "惊喜": 2,
            "就这": 0,
            "后悔": -1,
            "离谱": -2
        }
        emotion_adj = emotion_adjustments.get(review.reality.emotion_tag, 0)

        # Adjust based on whether user corrected AI
        correction_adj = 1 if review.reality.corrected_ai else 0

        score = base_score + emotion_adj + correction_adj
        return max(1.0, min(10.0, score))

    def update_personal_model(
        self,
        current_model: PersonalModel,
        review: Review,
        scene_tag: str
    ) -> PersonalModel:
        """Update personal model based on review.

        Args:
            current_model: Current personal model
            review: The review record
            scene_tag: Identified scene tag

        Returns:
            Updated personal model
        """
        # Add regret record if user felt regret
        if review.reality.emotion_tag in ["后悔", "离谱"]:
            regret_record = RegretRecord(
                scene_tag=scene_tag,
                choice=review.simulation_id,  # Would use actual choice
                regret_level=self._emotion_to_regret_level(review.reality.emotion_tag),
                timestamp=review.created_at
            )
            current_model.regret_history.append(regret_record)

        # Apply decay to old records (half-life 30 days)
        current_model.regret_history = self._apply_regret_decay(
            current_model.regret_history
        )

        # Mark cold start as migrated after first review
        if not current_model.cold_start_migrated:
            current_model.cold_start_migrated = True

        return current_model

    def generate_review_insights(
        self,
        simulation: Simulation,
        review: Review,
        attribute_comparison: Dict[str, float],
        scene_tag: str
    ) -> Dict[str, any]:
        """Generate insights from review comparison.

        Args:
            simulation: The original simulation
            review: The review record
            attribute_comparison: Per-attribute comparison results
            scene_tag: Scene tag

        Returns:
            Dict of insights and recommendations
        """
        insights = {
            "overall_accuracy": sum(attribute_comparison.values()) / len(attribute_comparison),
            "problematic_attributes": [],
            "pattern_detected": False,
            "recommendations": []
        }

        # Find problematic attributes
        for attr, accuracy in attribute_comparison.items():
            if accuracy < 0.5:
                insights["problematic_attributes"].append(attr)

        # Detect patterns if enough history
        if len(simulation.user_id) > 0:  # Would check user history length
            recent_same_scene = self._get_recent_same_scene_reviews(
                simulation.user_id, scene_tag, days=30
            )
            if len(recent_same_scene) >= 2:
                insights["pattern_detected"] = True
                insights["recommendations"].append(
                    f"你在【{scene_tag}】场景下似乎有固定模式，建议尝试不同选择"
                )

        # Generate attribute-specific recommendations
        if "energy" in insights["problematic_attributes"]:
            insights["recommendations"].append("精力管理较差：建议关注作息规律")

        if "emotion" in insights["problematic_attributes"]:
            insights["recommendations"].append("情绪波动较大：建议增加放松活动")

        if "academic" in insights["problematic_attributes"]:
            insights["recommendations"].append("学业影响与预期不符：建议调整学习策略")

        return insights

    def _emotion_to_regret_level(self, emotion_tag: str) -> float:
        """Convert emotion tag to regret level.

        Args:
            emotion_tag: Emotion tag string

        Returns:
            Regret level (0-1)
        """
        mapping = {
            "惊喜": 0.1,
            "就这": 0.3,
            "后悔": 0.7,
            "离谱": 0.95
        }
        return mapping.get(emotion_tag, 0.5)

    def _apply_regret_decay(self, records: List[RegretRecord]) -> List[RegretRecord]:
        """Apply time decay to regret records.

        Args:
            records: List of regret records

        Returns:
            Filtered and decayed records
        """
        now = datetime.utcnow()
        decayed = []

        for record in records:
            days_old = (now - record.timestamp).days
            # Half-life of 30 days
            decay_factor = 0.5 ** (days_old / 30)

            # Only keep if decayed weight > 0.1
            if decay_factor > 0.1:
                decayed.append(record)

        return decayed

    def _get_recent_same_scene_reviews(
        self,
        user_id: str,
        scene_tag: str,
        days: int
    ) -> List[Review]:
        """Get recent reviews for same scene tag.

        Args:
            user_id: User ID
            scene_tag: Scene tag
            days: Number of days to look back

        Returns:
            List of recent reviews
        """
        # This would query the database
        # Placeholder implementation
        return []