from fastapi.testclient import TestClient
from app.main import app
from app.api.routines import File, Recording, record
from tests.operator_session import register_operator


def test_rename_detected_even_with_an_unchanged_duplicate():
    def file(path):
        return File(path=path, digest="a" * 64)
    result = record(Recording(
        before=[file("Draft.pdf"), file("Backup.pdf")],
        after=[file("Final.pdf"), file("Backup.pdf")],
    ), who="operator")
    assert [step.model_dump() for step in result["steps"]] == [
        {"action":"rename", "source":"Draft.pdf", "target":"Final.pdf"},
    ]
    assert not result["skipped"]


def test_sourced_meeting_and_calendar_draft():
    with TestClient(app) as client:
        msg=dict(id="mail1",subject="Re: Launch review",sender="Nora",body="Can we review the timeline? I will send the budget.")
        assert client.post("/api/v1/meeting-prep/brief",json={"messages":[msg]}).status_code==401
        register_operator(client)
        brief=client.post("/api/v1/meeting-prep/brief",json={"messages":[msg]}).raise_for_status().json()
        assert brief["agenda"][0]["text"]=="Launch review"
        assert brief["questions"][0]["source"]=="mail1" and brief["commitments"][0]["sender"]=="Nora"
        draft=client.post("/api/v1/meeting-prep/calendar",json=dict(title="Budget, Q4",starts="2026-12-08T15:30:00+05:00",minutes=45,description="Discuss\nPlan")).raise_for_status()
        assert "DTSTART:20261208T103000Z" in draft.text and "DTEND:20261208T111500Z" in draft.text
        assert "SUMMARY:Budget\\, Q4" in draft.text and "DESCRIPTION:Discuss\\nPlan" in draft.text


def test_record_save_preview_and_owner_isolation():
    stamp=lambda path,digest:dict(path=path,digest=digest*64)
    original=[stamp("mail.pdf","1"),stamp("notes.txt","2")]
    final=[stamp("Archive/mail.pdf","1"),stamp("notes.txt","2"),stamp("Backup/notes.txt","2")]
    root="/api/v1/routines"
    with TestClient(app) as client:
        register_operator(client)
        recording=client.post(root+"/record",json={"before":original,"after":final}).raise_for_status().json()
        assert [s["action"] for s in recording["steps"]]==["move","copy"] and not recording["skipped"]
        saved=client.post(root,json=dict(name="File report",steps=recording["steps"])).raise_for_status().json()
        assert any(r["id"]==saved["id"] for r in client.get(root).json())
        url=f"{root}/{saved['id']}/preview"
        assert client.post(url,json=dict(files=original)).raise_for_status().json()["ready"]
        assert not client.post(url,json=dict(files=final)).raise_for_status().json()["ready"]
        assert client.post(root,json=dict(name="Bad path",steps=[dict(action="move",source="notes.txt",target="../notes.txt")])).status_code==422
        other=TestClient(app)
        register_operator(other)
        assert other.post(url,json=dict(files=original)).status_code==404


def test_routine_agent_remembers_a_corrected_destination():
    with TestClient(app) as client:
        register_operator(client)
        root="/api/v1/routines"
        step=dict(action="move",source="invoice-january.pdf",target="Invoices/invoice-january.pdf")
        rid=client.post(root,json=dict(name="File invoices",steps=[step])).raise_for_status().json()["id"]
        route=f"{root}/{rid}"
        def plan(name):
            return client.post(route+"/learned-plan",json={"files":[dict(path=name,digest="a"*64)]}).raise_for_status().json()
        assert plan("invoice-february.pdf")["steps"][0]["target"]=="Invoices/invoice-february.pdf"
        feedback=dict(action="move",source="invoice-february.pdf",target="Finance/invoice-february.pdf")
        client.post(route+"/feedback",json=feedback).raise_for_status()
        assert plan("invoice-march.pdf")["steps"][0]["target"]=="Finance/invoice-march.pdf"
        assert not plan("manual.pdf")["steps"]
        other=TestClient(app)
        register_operator(other)
        assert other.post(route+"/feedback",json=feedback).status_code==404
