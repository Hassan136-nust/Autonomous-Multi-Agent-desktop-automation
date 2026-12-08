"""Run against a local Orrery stack sharing this machine's temporary directory."""
import os
import time
import uuid
from pathlib import Path
from tempfile import TemporaryDirectory

import httpx


def main():
    api = os.getenv("ORRERY_SMOKE_API", "http://127.0.0.1:8000") + "/api/v1"
    queue = os.getenv("ORRERY_SMOKE_CONTROL", "http://127.0.0.1:4000")
    with TemporaryDirectory() as folder, httpx.Client(timeout=20, trust_env=False) as user:
        path = Path(folder, "sample.py")
        original = "def compute(x):\n    return (x + 1\n"
        path.write_text(original)
        user.post(api + "/auth/register", json={
            "email": f"demo-{uuid.uuid4().hex}@orrery.ai", "password": uuid.uuid4().hex,
        }).raise_for_status()
        project = user.post(api + "/projects", json={"name": "Queue smoke", "root_path": folder})
        project.raise_for_status()
        workflow = user.post(api + "/workflows", json={
            "mode": "devops", "goal": "Fix sample.py", "project_id": project.json()["id"],
        }).raise_for_status().json()
        wid = workflow["workflow_id"]
        url = api + "/workflows/" + wid
        job = {"workflow_id": wid, "operation": "workspace-fix"}
        queued = user.post(queue + "/control/enqueue", json=job).raise_for_status().json()
        duplicate = user.post(queue + "/control/enqueue", json=job).raise_for_status().json()
        assert queued["job_id"] == duplicate["job_id"]
        for _ in range(90):
            receipt = user.get(url + "/dispatch").raise_for_status().json()["result"]
            if receipt:
                break
            time.sleep(1)
        assert receipt and receipt["status"] == "awaiting_approval"
        assert path.read_text() == original
        grant = user.post(url + "/job-grant?operation=workspace-fix").raise_for_status().json()["grant"]
        replay = user.post(url + "/dispatch", headers={"X-Orrery-Job": grant}).raise_for_status().json()
        assert replay == receipt
        decision = user.post(api + f"/approvals/{wid}/decide", json={"decision": "approved"})
        assert decision.raise_for_status().json()["promoted_files"] == ["sample.py"]
        compile(path.read_text(), str(path), "exec")
        assert user.post(api + f"/approvals/{wid}/decide", json={"decision": "approved"}).status_code == 400
        print("PASS: registered operator, duplicate enqueue, review, dispatch replay, single promotion")


if __name__ == "__main__":
    main()
