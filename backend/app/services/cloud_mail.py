"""One-use approval for the separate Gmail delivery function on Vercel."""
import base64
from email.policy import SMTP
import hashlib
import json
import secrets
import time
from urllib.parse import urlsplit

import httpx

from app.config import settings

_pending: dict[str, tuple[float, str]] = {}


def claim(ticket: str, digest: str) -> bool:
    entry = _pending.pop(ticket, None)
    return bool(entry and entry[0] > time.monotonic() and secrets.compare_digest(entry[1], digest))


async def deliver(config, message):
    origin = urlsplit(settings.GITHUB_WEB_URL)
    if origin.scheme != "https" or not origin.hostname or not origin.hostname.endswith(".vercel.app"):
        raise ValueError("Configure the production Vercel address before sending.")
    if config["host"].lower() != "smtp.gmail.com":
        raise ValueError("Cloud delivery currently supports Gmail app passwords only.")
    recipient = message["To"].addresses
    if len(recipient) != 1 or not recipient[0].domain:
        raise ValueError("Select one valid recipient.")
    body = json.dumps(dict(username=config["username"], password=config["password"],
                           to=recipient[0].addr_spec,
                           raw=base64.b64encode(message.as_bytes(policy=SMTP)).decode())).encode()
    ticket = secrets.token_urlsafe(32)
    _pending[ticket] = (time.monotonic() + 45, hashlib.sha256(body).hexdigest())
    try:
        async with httpx.AsyncClient(timeout=35) as client:
            response = await client.post(f"https://{origin.hostname}/api/mail-delivery", content=body,
                                         headers={"Content-Type": "application/json", "X-Approval": ticket})
        if response.status_code == 422:
            raise ValueError("Gmail declined sign-in. Check your email and Gmail app password.")
        if response.status_code != 200 or response.json().get("sent") is not True:
            raise ValueError("Gmail did not confirm delivery. Check Sent before retrying.")
    except httpx.HTTPError:
        raise ValueError("Delivery could not be confirmed. Check Sent before retrying.") from None
    finally:
        _pending.pop(ticket, None)
