from helpers import create_assessment, new_client, register_customer, register_epc

BASE_PAYLOAD = {
    "customer_type": "household",
    "province": "Hà Nội",
    "monthly_bill": 3_000_000,
    "monthly_consumption_kwh": 900,
    "daytime_ratio": 0.4,
    "roof_area_m2": 40,
    "roof_authorization": "owned",
    "timeframe": "3_6m",
}


def test_estimate_returns_assumptions_formula_and_limitations(client):
    response = client.post("/api/assessments/estimate", json=BASE_PAYLOAD)
    assert response.status_code == 200
    body = response.json()

    assert body["status"] == "ok"
    assert "Dữ liệu minh họa" in body["label"]
    assert len(body["assumptions"]) == 5
    assert len(body["steps"]) >= 5
    assert body["results"]["capacity_kwp"] > 0
    assert body["results"]["annual_savings_vnd"] > 0
    assert body["results"]["price_source"] == "derived"
    assert len(body["limitations"]) >= 3


def test_estimate_reports_insufficient_data_instead_of_guessing(client):
    response = client.post(
        "/api/assessments/estimate",
        json={"customer_type": "household", "province": "Hà Nội"},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "insufficient_data"
    assert body["results"] is None
    assert body["message"].startswith("Chưa đủ dữ liệu")


def test_estimate_rejects_invalid_numbers(client):
    payload = dict(BASE_PAYLOAD, monthly_bill=-1)
    assert client.post("/api/assessments/estimate", json=payload).status_code == 422

    payload = dict(BASE_PAYLOAD, daytime_ratio=1.5)
    assert client.post("/api/assessments/estimate", json=payload).status_code == 422


def test_estimate_rejects_missing_required_fields(client):
    payload = dict(BASE_PAYLOAD)
    payload.pop("customer_type")
    assert client.post("/api/assessments/estimate", json=payload).status_code == 422


def test_customer_can_save_and_list_assessment(client):
    register_customer(client, "an@example.com")
    created = create_assessment(client)
    assert created["estimate_status"] == "ok"
    assert created["input_assumptions"]["label"].startswith("Dữ liệu minh họa")

    listing = client.get("/api/assessments")
    assert listing.status_code == 200
    assert len(listing.json()) == 1


def test_epc_cannot_create_assessment(client):
    register_epc(client, "epc@example.com")
    response = client.post("/api/assessments", json=BASE_PAYLOAD)
    assert response.status_code == 403


def test_other_customer_cannot_read_assessment(client):
    register_customer(client, "an@example.com")
    assessment = create_assessment(client)

    other = new_client()
    register_customer(other, "binh@example.com")
    assert other.get(f"/api/assessments/{assessment['id']}").status_code == 403


def test_owner_can_delete_unused_assessment(client):
    register_customer(client, "an@example.com")
    assessment = create_assessment(client)
    assert client.delete(f"/api/assessments/{assessment['id']}").status_code == 204
    assert client.get("/api/assessments").json() == []
