from uuid import uuid4


def register_operator(client):
    response = client.post("/api/v1/auth/register", json={
        "email": f"operator-{uuid4().hex}@orrery.ai", "password": uuid4().hex,
    })
    response.raise_for_status()
