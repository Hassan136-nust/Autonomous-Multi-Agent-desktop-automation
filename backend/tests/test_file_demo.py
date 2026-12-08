from fastapi.testclient import TestClient
from app.main import app
from app.api.file_demo import _samples
from pathlib import Path
from tests.operator_session import register_operator


def test_review_organize_and_undo_sample_file():
    with TestClient(app) as client:
        register_operator(client)
        route = "/api/v1/file-demo"
        first = client.get(route).raise_for_status().json()
        approval = {"revision": first["revision"]}
        moved = client.post(route + "/approve", json=approval).raise_for_status().json()
        assert moved["moved"] and moved["source"] == first["target"]
        sample = next(Path(_samples.name).glob("*/Documents/meeting-notes.txt"))
        content = sample.read_bytes()
        assert client.post(route + "/approve", json=approval).status_code == 409
        undone = client.post(route + "/approve", json={"revision": moved["revision"]}).raise_for_status().json()
        assert not undone["moved"] and not sample.exists()
        assert (sample.parents[1] / first["source"]).read_bytes() == content
        assert client.post(route + "/approve", json=approval).status_code == 409
