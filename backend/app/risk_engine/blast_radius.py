# -*- coding: utf-8 -*-
"""
3D Spatial Blast Radius Calculator
Predictive Risk Intelligence Engine (PRE)
"""

import math
from typing import Dict, Any, List


class BlastRadiusCalculator:
    COLOR_MAP = {
        "LOW": "#10b981",       # Emerald Green
        "MEDIUM": "#f59e0b",    # Amber
        "HIGH": "#f97316",      # Vibrant Orange
        "CRITICAL": "#ef4444"   # Crimson Red
    }

    @classmethod
    def compute_3d_blast_radius(
        cls,
        target_resource: str,
        risk_score: float,
        risk_level: str,
        dependent_resources: List[str] = None
    ) -> Dict[str, Any]:
        """
        Generates 3D spatial nodes and connection edges for rendering the
        blast radius volumetric field in the React Three Fiber canvas.
        """
        dependent_resources = dependent_resources or []
        primary_color = cls.COLOR_MAP.get(risk_level, "#3b82f6")

        # Central target node at spatial focus (0, 0, 0)
        nodes = [{
            "id": "target_primary",
            "name": target_resource,
            "type": "primary_target",
            "position": [0.0, 0.0, 0.0],
            "risk_score": risk_score,
            "risk_level": risk_level,
            "color": primary_color,
            "radius": 1.2
        }]

        edges = []
        count = len(dependent_resources)

        # Distribute secondary affected nodes in a 3D spherical shell
        for idx, res in enumerate(dependent_resources):
            angle = (2.0 * math.pi * idx) / max(1, count)
            elevation = math.sin(idx) * 1.5
            dist = 3.5 + (risk_score / 35.0)

            x = round(dist * math.cos(angle), 2)
            y = round(elevation, 2)
            z = round(dist * math.sin(angle), 2)

            node_id = f"dep_node_{idx}"
            nodes.append({
                "id": node_id,
                "name": res,
                "type": "dependent_resource",
                "position": [x, y, z],
                "risk_score": max(10.0, risk_score * 0.7),
                "color": primary_color,
                "radius": 0.6
            })

            edges.append({
                "source": "target_primary",
                "target": node_id,
                "thickness": 0.05 + (risk_score / 1000.0)
            })

        return {
            "target": target_resource,
            "risk_level": risk_level,
            "risk_score": risk_score,
            "volumetric_radius": round(3.5 + (risk_score / 25.0), 2),
            "primary_color": primary_color,
            "total_impacted_nodes": len(nodes),
            "nodes": nodes,
            "edges": edges
        }
