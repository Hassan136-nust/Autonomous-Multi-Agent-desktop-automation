from fastapi.testclient import TestClient
from app.main import app
from app.agents.routine_agent import suggest
from app.api.routines import build_plan
from tests.operator_session import register_operator


def test_copy_suffix_and_explanations():
    rule = dict(action="copy", source="invoiceJan.pdf", target="Copies/invoiceJan_backup.pdf")
    steps, skipped = suggest(["invoiceFeb.pdf", "draft.txt"], [rule])
    assert steps[0]["target"] == "Copies/invoiceFeb_backup.pdf"
    assert steps[0]["action"] == "copy"
    assert steps[0]["examples"] == ["invoiceJan.pdf"]
    assert skipped[0]["path"] == "draft.txt"


def test_conflicts_and_idempotence():
    one = dict(action="rename", source="report1.pdf", target="report1_final.pdf")
    two = dict(action="rename", source="report2.pdf", target="report2_signed.pdf")
    assert suggest(["report3.pdf"], [one,two])[1][0]["reason"] == "Conflicting examples"
    assert not suggest(["report3_final.pdf"], [one])[0]
    assert not suggest(["report3.pdf"], [one,one])[0][0]["target"].endswith("_final_final.pdf")
    assert not suggest(["new.pdf"], [one,one])[0]
    assert not build_plan([one], {"report1.pdf":"a","report1_final.pdf/nested":"b"})["ready"]


def test_memory_reset_and_delete_are_personal():
    root = "/api/v1/routines"
    with TestClient(app) as client:
        register_operator(client)
        files = [dict(path=path, digest="a"*64) for path in ["note.md","copy.md"]]
        summary = client.post(root+"/inspect",json={"files":files}).raise_for_status().json()
        assert summary == {"count":2,"types":{".md":2},"duplicates":[["copy.md","note.md"]]}
        step = dict(action="move",source="note.md",target="Notes/note.md")
        rid = client.post(root,json={"name":"Sort","steps":[step]}).raise_for_status().json()["id"]
        url = root+"/"+rid
        client.post(url+"/feedback",json=step).raise_for_status()
        assert client.get(root).json()[0]["feedback"] == [step]
        other = TestClient(app)
        register_operator(other)
        assert other.delete(url+"/feedback").status_code == 404
        assert other.delete(url).status_code == 404
        client.delete(url+"/feedback").raise_for_status()
        assert not client.get(root).json()[0]["feedback"]
        client.delete(url).raise_for_status()
        assert not client.get(root).json()


def test_predict_new_stable_files_only_and_edit_memory():
    root = "/api/v1/routines"
    with TestClient(app) as client:
        register_operator(client)
        steps = [dict(action="copy", source=n, target="Archive/"+n)
                 for n in ("invoice-Jan.pdf", "invoice-Feb.pdf")]
        rid = client.post(root, json={"name":"Invoices","steps":steps}).raise_for_status().json()["id"]
        url = root+"/"+rid
        files = [dict(path=name,digest="a"*64) for name in
                 ["invoice-old.pdf","invoice-new.pdf","invoice-changing.pdf","invoice-fresh.pdf"]]
        body = dict(before=files[:1], previous=files[:2]+[dict(files[2],digest="b"*64)], after=files)
        def predict():
            return client.post(url+"/predict",json=body).raise_for_status().json()
        result = predict()
        assert result["observed"] == ["invoice-new.pdf"]
        assert result["steps"][0]["automatic"]
        assert result["brain"][0]["words"] == ["invoice"]
        body["after"].append(dict(path="Archive/invoice-new.pdf",digest="b"*64))
        assert not predict()["steps"][0]["automatic"]
        body["after"].pop()
        other = TestClient(app)
        register_operator(other)
        assert other.post(url+"/predict", json=body).status_code == 404
        assert other.post(url+"/memory", json={"previous":steps[0]}).status_code == 404
        replacement = dict(steps[0],target="Book/invoice-Jan.pdf")
        client.post(url+"/memory", json={"previous":steps[0],"replacement":replacement}).raise_for_status()
        assert predict()["brain"][0]["conflict"]
        assert not predict()["steps"]
        assert client.post(url+"/memory", json={"previous":steps[0]}).status_code == 409
        client.post(url+"/memory",json={"previous":replacement}).raise_for_status()
        assert not predict()["steps"][0]["automatic"]
        assert client.post(url+"/memory",json={"previous":steps[1]}).status_code == 422


def test_autopilot_moves_and_renames_require_consistent_examples():
    from app.api.routines import brain, predict_plan
    for action, base in [("move","Finance/"), ("rename","paid-")]:
        examples = [dict(action=action,source=name,target=base+name)
                    for name in ("invoice-Jan.pdf","invoice-Feb.pdf")]
        assert brain(examples, [])[0]["automatic"]
        assert not brain(examples[:1], [])[0]["automatic"]
        files = {"invoice-Mar.pdf":"a"*64}
        step = predict_plan(files,files,examples,[])["steps"][0]
        assert step["automatic"] and step["target"] == base+"invoice-Mar.pdf"
        if action == "rename":
            assert not suggest(["paid-invoice-Mar.pdf"],examples)[0]
        blocked = predict_plan(files, {**files, step["target"]:"b"*64}, examples, [])
        assert not blocked["steps"][0]["automatic"]
        examples[1]["target"] = "Other/invoice-Feb.pdf"
        assert not brain(examples, [])[0]["automatic"]
