import base64
import difflib
import hashlib
import secrets
from urllib.parse import quote

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, StrictBool, StrictInt

from app.api import github as gh
from app.agents.github_issue import resolve, supported
from app.services.regression_check import run_cases

router = APIRouter(prefix="/verified-fixes", tags=["Verified fixes"])


class Case(BaseModel):
    input: StrictInt
    expected: StrictBool


class FixRequest(gh.AnalyzeFile):
    finding: str = Field(min_length=3, max_length=4000)
    function: str = Field(pattern=r"^[a-zA-Z_]\w{0,99}$")
    cases: list[Case] = Field(min_length=1, max_length=20)


async def report(before, after, path, function, cases):
    try:
        result = await run_cases(before, after, function, cases)
    except (ValueError, TimeoutError) as exc:
        raise HTTPException(422, str(exc) or "The regression check timed out.")
    result["diff"] = "\n".join(difflib.unified_diff(before.splitlines(), after.splitlines(),
                              "a/"+path, "b/"+path, lineterm=""))
    return result


@router.post("/prepare")
async def prepare(req: FixRequest, token=Depends(gh.credentials), who=Depends(gh.owner)):
    snapshot, url = await gh.current_review(req, token, who)
    if not supported(req.path) or not req.path.endswith(".py"):
        raise HTTPException(422, "Select a screened Python file.")
    rows = await gh.github(token, "GET", url+"/files", params={"per_page":100})
    row = next((r for r in rows if r["filename"]==req.path), None)
    if not row or row["status"]=="removed" or gh.review_file(row)["reason"]:
        raise HTTPException(422, "This file is unavailable for a verified fix.")
    root = gh.repo_path(snapshot["repo"])
    item = await gh.github(token,"GET",root+"/contents/"+quote(req.path),params={"ref":snapshot["head"]})
    if (not isinstance(item,dict) or item.get("type")!="file" or item.get("encoding")!="base64"
            or item.get("size",65537)>65536 or item["sha"]!=row["sha"]):
        raise HTTPException(422, "Choose a small text file at the reviewed revision.")
    try:
        source = base64.b64decode(item["content"]).decode()
    except ValueError:
        raise HTTPException(422,"The file must contain UTF-8 text.")
    gh.screen(source,"The source file")
    gh.screen(req.finding,"The selected finding")
    cases=[c.model_dump() for c in req.cases]
    after, summary, _ = await resolve(source,req.path,req.finding,f"Function: {req.function}. Expected cases: {cases}")
    gh.screen(after,"The proposed file")
    gh.screen(summary,"The change summary")
    result=await report(source, after, req.path, req.function, cases)
    pr=await gh.github(token,"GET",url)
    if pr["state"]!="open" or gh.revision(pr)!=(snapshot["base"],snapshot["head"]):
        raise HTTPException(409,"The PR changed. Reopen its review.")
    result.update(summary=summary,proposal=None)
    if result["verified"] and (pr["head"].get("repo") or {}).get("full_name")==snapshot["repo"]:
        result["proposal"]=gh.seal(dict(owner=who,purpose="screened-patch",parent_pr=snapshot["number"],connection=hashlib.sha256(token.encode()).hexdigest(),
            repo=snapshot["repo"],issue=snapshot["number"],path=req.path,base=pr["head"]["ref"],head=snapshot["head"],
            regression={"function":req.function,"cases":result["cases"]},
            blob=item["sha"],content=after,branch="huntr/review-fix-"+secrets.token_hex(6)))
    return result
