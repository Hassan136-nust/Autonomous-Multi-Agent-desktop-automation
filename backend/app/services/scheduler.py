# -*- coding: utf-8 -*-
"""
Recurring Daily Automation Scheduler
Supports: daily_9am (09:00 AM local time), every_2h (every 2 hours), or manual.
"""

from __future__ import annotations

import asyncio
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional

from app.observability.metrics import logger
from app.services.email_triage import email_triage_service


class DailyAutomationScheduler:
    VALID_SCHEDULES = ("daily_9am", "every_2h", "custom_time", "manual")

    def __init__(self) -> None:
        self.enabled: bool = False
        self.schedule_type: str = "daily_9am"
        self.custom_time: str = "09:00"
        self.source_mode: str = "demo"
        self.tone: str = "professional"
        self.owner_key: str = "default"
        self.last_run_at: Optional[str] = None
        self.next_run_at: Optional[str] = None
        self.run_history: List[Dict[str, Any]] = []
        self._running: bool = False
        self._task: Optional[asyncio.Task] = None

    def _compute_next_run(self, now: Optional[datetime] = None) -> Optional[str]:
        if not self.enabled or self.schedule_type == "manual":
            return None
        current = now or datetime.now()
        if self.schedule_type == "every_2h":
            nxt = current + timedelta(hours=2)
            return nxt.isoformat()
        if self.schedule_type == "custom_time":
            parts = self.custom_time.split(":")
            hh = int(parts[0])
            mm = int(parts[1])
            target = current.replace(hour=hh, minute=mm, second=0, microsecond=0)
            if target <= current:
                target = target + timedelta(days=1)
            return target.isoformat()
        # daily_9am
        target = current.replace(hour=9, minute=0, second=0, microsecond=0)
        if target <= current:
            target = target + timedelta(days=1)
        return target.isoformat()

    def configure(
        self,
        enabled: bool,
        schedule_type: str = "daily_9am",
        source_mode: str = "demo",
        tone: str = "professional",
        custom_time: Optional[str] = None,
        owner_key: str = "default",
    ) -> Dict[str, Any]:
        if schedule_type not in self.VALID_SCHEDULES:
            raise ValueError(f"Invalid schedule_type. Choose from: {self.VALID_SCHEDULES}")
        if custom_time is not None:
            try:
                hh_s, mm_s = custom_time.strip().split(":")
                hh, mm = int(hh_s), int(mm_s)
                if not (0 <= hh <= 23 and 0 <= mm <= 59):
                    raise ValueError
                self.custom_time = f"{hh:02d}:{mm:02d}"
            except Exception as exc:
                raise ValueError("custom_time must be in HH:MM 24-hour format (e.g. 14:30)") from exc
        self.enabled = bool(enabled) and schedule_type != "manual"
        self.schedule_type = schedule_type
        self.source_mode = source_mode
        self.tone = tone
        self.owner_key = owner_key
        self.next_run_at = self._compute_next_run()
        return self.get_status()

    def get_status(self) -> Dict[str, Any]:
        return {
            "enabled": self.enabled,
            "schedule_type": self.schedule_type,
            "custom_time": self.custom_time,
            "source_mode": self.source_mode,
            "tone": self.tone,
            "last_run_at": self.last_run_at,
            "next_run_at": self.next_run_at,
            "history_count": len(self.run_history),
            "recent_runs": self.run_history[-5:],
        }

    async def trigger_once(self, trigger_source: str = "scheduler") -> Dict[str, Any]:
        result = await email_triage_service.run_triage(
            source_mode=self.source_mode,
            tone=self.tone,
            trigger_source=trigger_source,
            owner_key=self.owner_key,
        )
        now_iso = datetime.now().isoformat()
        self.last_run_at = now_iso
        self.next_run_at = self._compute_next_run()
        self.run_history.append({
            "run_id": result["run_id"],
            "triggered_at": now_iso,
            "trigger_source": trigger_source,
            "counts": result["counts"],
            "drafts_count": len(result["drafts"]),
        })
        return result

    async def _loop(self) -> None:
        while self._running:
            try:
                if self.enabled and self.next_run_at:
                    due_at = datetime.fromisoformat(self.next_run_at)
                    if datetime.now() >= due_at:
                        await self.trigger_once(trigger_source=f"schedule:{self.schedule_type}")
            except Exception as exc:
                logger.warning("scheduler_tick_error", error=str(exc))
            await asyncio.sleep(30)

    async def start(self) -> None:
        if self._running:
            return
        self._running = True
        self._task = asyncio.create_task(self._loop())

    async def stop(self) -> None:
        self._running = False
        if self._task:
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass
            self._task = None


class MailSchedules:
    def __init__(self):
        self.accounts = {}

    def account(self, owner):
        if owner not in self.accounts:
            self.accounts[owner] = DailyAutomationScheduler()
        return self.accounts[owner]

    async def start(self):
        for schedule in self.accounts.values():
            await schedule.start()

    async def stop(self):
        for schedule in list(self.accounts.values()):
            await schedule.stop()


daily_scheduler = MailSchedules()
