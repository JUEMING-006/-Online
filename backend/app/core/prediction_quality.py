"""Prediction quality diagnosis engine.

Analyzes user's simulation accuracy over time and generates
prompt adjustment suggestions for improving future predictions.
"""

from datetime import datetime, timedelta
from typing import Dict, List, Optional, Any, Tuple
from collections import defaultdict


class PredictionQualityEngine:
    """Engine for diagnosing prediction quality and generating adjustments."""

    def __init__(self):
        self.min_samples = 2  # 最少需要2次复盘数据才能分析
        self.attribute_keys = ["academic", "social", "energy", "wealth", "deviation", "emotion"]
        self.attribute_names = {
            "academic": "学术力",
            "social": "社交力",
            "energy": "精力值",
            "wealth": "财富力",
            "deviation": "航向值",
            "emotion": "情绪值",
        }

    def diagnose_bias(
        self,
        user_id: str,
        simulations_db: Dict[str, Any],
        reviews_db: Dict[str, Any],
    ) -> Dict[str, Any]:
        """Analyze user's prediction bias across recent simulations.
        
        Args:
            user_id: The user ID
            simulations_db: All simulations storage
            reviews_db: All reviews storage
            
        Returns:
            Diagnosis dict with accuracy, bias, trend, and prompt adjustment
        """
        # 找到该用户的所有复盘记录及对应的推演记录
        paired_data = self._get_paired_data(user_id, simulations_db, reviews_db)
        
        if len(paired_data) < self.min_samples:
            return {
                "overall_accuracy": None,
                "attribute_bias": {},
                "worst_attribute": None,
                "trend": "insufficient_data",
                "sample_count": len(paired_data),
                "prompt_adjustment": None,
            }
        
        # 计算每次的属性准确率
        accuracies = []
        attribute_errors: Dict[str, List[float]] = defaultdict(list)
        
        for sim_attrs, actual_attrs in paired_data:
            acc = self.calculate_accuracy(sim_attrs, actual_attrs)
            accuracies.append(acc)
            
            # 计算每个属性的偏差（正=预测偏低, 负=预测偏高）
            for attr in self.attribute_keys:
                sim_val = sim_attrs.get(attr, 0)
                actual_val = actual_attrs.get(attr, 0)
                error = actual_val - sim_val  # 正=预测偏低，负=预测偏高
                attribute_errors[attr].append(error)
        
        # 总体准确率
        overall_accuracy = sum(accuracies) / len(accuracies) if accuracies else 0.0
        
        # 每个属性的平均偏差
        attribute_bias = {}
        for attr in self.attribute_keys:
            errors = attribute_errors.get(attr, [])
            if errors:
                attribute_bias[attr] = round(sum(errors) / len(errors), 2)
            else:
                attribute_bias[attr] = 0.0
        
        # 找最差属性（偏差绝对值最大的）
        worst_attribute = max(attribute_bias.keys(), key=lambda k: abs(attribute_bias[k]))
        if abs(attribute_bias[worst_attribute]) < 0.5:
            worst_attribute = None  # 偏差不明显
        
        # 趋势分析（对比前半段和后半段准确率）
        trend = self._analyze_trend(accuracies)
        
        # 生成 prompt 调整建议
        prompt_adjustment = self._generate_prompt_adjustment(
            attribute_bias, worst_attribute, overall_accuracy
        )
        
        return {
            "overall_accuracy": round(overall_accuracy, 3),
            "attribute_bias": attribute_bias,
            "worst_attribute": worst_attribute,
            "trend": trend,
            "sample_count": len(paired_data),
            "prompt_adjustment": prompt_adjustment,
        }

    def calculate_accuracy(
        self,
        simulated_attrs: Dict[str, Any],
        actual_attrs: Dict[str, Any]
    ) -> float:
        """Calculate accuracy between simulated and actual attribute changes.
        
        Uses normalized error: 1 - (avg absolute error / max possible range)
        
        Returns:
            Accuracy score between 0.0 and 1.0
        """
        errors = []
        for attr in self.attribute_keys:
            sim_val = float(simulated_attrs.get(attr, 0))
            actual_val = float(actual_attrs.get(attr, 0))
            # Normalize error by max range (20: from -10 to +10)
            normalized_error = abs(sim_val - actual_val) / 20.0
            errors.append(normalized_error)
        
        avg_error = sum(errors) / len(errors) if errors else 0.0
        return max(0.0, 1.0 - avg_error)

    def get_user_stats(
        self,
        user_id: str,
        simulations_db: Dict[str, Any],
        reviews_db: Dict[str, Any],
        days: int = 30,
    ) -> Dict[str, Any]:
        """Get user's recent prediction stats summary.
        
        Args:
            user_id: User ID
            simulations_db: Simulations storage
            reviews_db: Reviews storage
            days: Lookback period in days
            
        Returns:
            Stats summary dict
        """
        paired_data = self._get_paired_data(user_id, simulations_db, reviews_db)
        
        if not paired_data:
            return {
                "total_simulations": 0,
                "total_reviews": 0,
                "avg_accuracy": None,
                "best_attribute": None,
                "worst_attribute": None,
            }
        
        accuracies = [self.calculate_accuracy(s, a) for s, a in paired_data]
        
        # Per-attribute accuracy
        attr_accuracies: Dict[str, List[float]] = defaultdict(list)
        for sim_attrs, actual_attrs in paired_data:
            for attr in self.attribute_keys:
                sim_val = float(sim_attrs.get(attr, 0))
                actual_val = float(actual_attrs.get(attr, 0))
                attr_acc = 1.0 - abs(sim_val - actual_val) / 20.0
                attr_accuracies[attr].append(max(0.0, attr_acc))
        
        avg_attr_acc = {
            attr: round(sum(accs) / len(accs), 3)
            for attr, accs in attr_accuracies.items()
            if accs
        }
        
        best_attr = max(avg_attr_acc.keys(), key=lambda k: avg_attr_acc[k]) if avg_attr_acc else None
        worst_attr = min(avg_attr_acc.keys(), key=lambda k: avg_attr_acc[k]) if avg_attr_acc else None
        
        return {
            "total_simulations": len(paired_data),
            "total_reviews": len(paired_data),
            "avg_accuracy": round(sum(accuracies) / len(accuracies), 3) if accuracies else None,
            "best_attribute": best_attr,
            "worst_attribute": worst_attr,
            "per_attribute_accuracy": avg_attr_acc,
        }

    def _get_paired_data(
        self,
        user_id: str,
        simulations_db: Dict[str, Any],
        reviews_db: Dict[str, Any],
    ) -> List[Tuple[Dict[str, Any], Dict[str, Any]]]:
        """Get paired (simulated_attrs, actual_attrs) for a user.
        
        Matches reviews to their corresponding simulations.
        """
        paired = []
        
        for review_id, review_data in reviews_db.items():
            if review_data.get("user_id") != user_id:
                continue
            
            sim_id = review_data.get("simulation_id", "")
            if not sim_id or sim_id not in simulations_db:
                continue
            
            sim_data = simulations_db[sim_id]
            sim_result = sim_data.get("sim_result", {})
            sim_attrs = sim_result.get("attribute_changes", {})
            
            # 从复盘中获取实际属性变化
            reality = review_data.get("reality", {})
            actual_attrs = reality.get("actual_attribute_changes", {})
            
            # 如果复盘没有具体属性变化数据，尝试从偏离度推算
            if not actual_attrs:
                # 使用 course_correction 作为近似（如果有的话）
                deviation_level = reality.get("deviation_level", "")
                if deviation_level == "close":
                    actual_attrs = sim_attrs  # 接近则视为相同
                elif deviation_level == "partial":
                    # 部分偏离：将预测值减半作为近似
                    actual_attrs = {k: int(v * 0.5) for k, v in sim_attrs.items()}
                elif deviation_level == "different":
                    # 大幅偏离：反转预测
                    actual_attrs = {k: int(v * -0.3) for k, v in sim_attrs.items()}
                else:
                    continue  # 无法确定实际值，跳过
            
            if sim_attrs and actual_attrs:
                paired.append((sim_attrs, actual_attrs))
        
        return paired

    def _analyze_trend(self, accuracies: List[float]) -> str:
        """Analyze whether prediction accuracy is improving or declining."""
        if len(accuracies) < 4:
            return "stable"
        
        mid = len(accuracies) // 2
        first_half_avg = sum(accuracies[:mid]) / mid
        second_half_avg = sum(accuracies[mid:]) / (len(accuracies) - mid)
        
        diff = second_half_avg - first_half_avg
        if diff > 0.05:
            return "improving"
        elif diff < -0.05:
            return "declining"
        else:
            return "stable"

    def _generate_prompt_adjustment(
        self,
        attribute_bias: Dict[str, float],
        worst_attribute: Optional[str],
        overall_accuracy: float,
    ) -> Optional[str]:
        """Generate prompt adjustment text based on bias analysis."""
        if not worst_attribute:
            return None
        
        worst_bias = attribute_bias.get(worst_attribute, 0)
        attr_name = self.attribute_names.get(worst_attribute, worst_attribute)
        
        parts = []
        
        if abs(worst_bias) >= 1.0:
            if worst_bias < 0:
                parts.append(
                    f"注意：历史数据显示你对该用户的{attr_name}预测系统性偏高"
                    f"（平均高估{abs(worst_bias):.1f}点），请适当降低{attr_name}的正向变化或增大负向变化。"
                )
            else:
                parts.append(
                    f"注意：历史数据显示你对该用户的{attr_name}预测系统性偏低"
                    f"（平均低估{worst_bias:.1f}点），请适当增大{attr_name}的变化幅度。"
                )
        
        # 检查其他偏差较大的属性
        other_biased = [
            (attr, bias) for attr, bias in attribute_bias.items()
            if attr != worst_attribute and abs(bias) >= 0.8
        ]
        for attr, bias in other_biased[:2]:  # 最多提示2个
            name = self.attribute_names.get(attr, attr)
            direction = "偏高" if bias < 0 else "偏低"
            parts.append(f"{name}预测{direction}（偏差{abs(bias):.1f}）。")
        
        if overall_accuracy < 0.6:
            parts.append("整体推演准确率较低，请更谨慎地评估属性变化。")
        
        return " ".join(parts) if parts else None
