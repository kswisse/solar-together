from helpers import PASSWORD, login, make_admin, new_client, register_customer, register_epc


def test_register_customer_and_read_own_profile(client):
    data = register_customer(client, "an@example.com", full_name="Nguyễn An")
    assert data["role"] == "customer"
    assert data["email"] == "an@example.com"

    me = client.get("/api/auth/me")
    assert me.status_code == 200
    assert me.json()["customer"]["consent_privacy_at"] is not None


def test_register_rejects_duplicate_email(client):
    register_customer(client, "an@example.com")
    response = client.post(
        "/api/auth/register",
        json={
            "full_name": "Nguyễn An 2",
            "email": "an@example.com",
            "password": PASSWORD,
            "role": "customer",
            "consent_privacy": True,
        },
    )
    assert response.status_code == 409


def test_register_requires_privacy_consent(client):
    response = client.post(
        "/api/auth/register",
        json={
            "full_name": "Nguyễn An",
            "email": "an@example.com",
            "password": PASSWORD,
            "role": "customer",
            "consent_privacy": False,
        },
    )
    assert response.status_code == 422


def test_login_rejects_wrong_password(client):
    register_customer(client, "an@example.com")
    client.post("/api/auth/logout")
    response = login(client, "an@example.com", "WrongPassword123")
    assert response.status_code == 401
    assert client.get("/api/auth/me").status_code == 401


def test_logout_clears_session(client):
    register_customer(client, "an@example.com")
    assert client.post("/api/auth/logout").status_code == 200
    assert client.get("/api/auth/me").status_code == 401


def test_epc_registration_starts_unverified(client):
    data = register_epc(client, "epc@example.com", company_name="Công ty Minh Họa")
    assert data["epc"]["verification_status"] == "unverified"
    assert data["epc"]["is_verified"] is False


def test_customer_cannot_call_admin_api(client):
    register_customer(client, "an@example.com")
    assert client.get("/api/admin/overview").status_code == 403


def test_anonymous_cannot_call_protected_api(client):
    assert client.get("/api/auth/me").status_code == 401
    assert client.get("/api/admin/overview").status_code == 401


def test_suspended_account_is_rejected_at_login(client):
    user = register_customer(client, "an@example.com")
    admin_client = new_client()
    make_admin()
    assert login(admin_client, "admin@demo.solartogether.vn").status_code == 200

    response = admin_client.patch(f"/api/admin/users/{user['id']}/status", json={"status": "suspended"})
    assert response.status_code == 200

    fresh = new_client()
    assert login(fresh, "an@example.com").status_code == 403
