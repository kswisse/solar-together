"""Reproducible calculation cases.

Numbers are fixed so a change to `assumptions.py` that alters a formula, a unit or a
rounding rule fails here instead of shipping silently.
"""

import pytest

from app.assumptions import ASSUMPTIONS, estimate


def test_base_case_matches_hand_calculation():
    result = estimate(
        monthly_bill=3_000_000, monthly_consumption_kwh=900, daytime_ratio=0.4, roof_area_m2=40
    )
    assert result["status"] == "ok"
    assert result["results"] == {
        "electricity_price_vnd_per_kwh": 3_333,
        "price_source": "derived",
        "consumption_source": "user",
        "daytime_ratio": 0.4,
        "daytime_ratio_source": "user",
        # (900 / 30) / 3.8 = 7.8947 -> rounded up to the nearest 0.5 kWp step
        "capacity_kwp": 8.0,
        "capacity_limited_by": "nhu cầu sử dụng điện",
        # 8.0 kWp x 3.8 kWh/kWp/day x 365
        "annual_production_kwh": 11_096,
        # min(11096, 900 x 12 x 0.4)
        "self_consumed_kwh": 4_320,
        # 4320 x (3_000_000 / 900)
        "annual_savings_vnd": 14_400_000,
        # 8.0 kWp x 15_000_000 VND/kWp
        "estimated_investment_vnd": 120_000_000,
        # 120_000_000 / 14_400_000
        "simple_payback_years": 8.3,
    }
    assert result["warnings"] == []


def test_roof_area_limits_capacity_when_it_is_the_smaller_number():
    result = estimate(
        monthly_bill=3_000_000, monthly_consumption_kwh=900, daytime_ratio=0.4, roof_area_m2=10
    )
    assert result["results"]["capacity_kwp"] == 2.0
    assert result["results"]["capacity_limited_by"] == "diện tích mái"


def test_bill_only_uses_documented_defaults():
    result = estimate(
        monthly_bill=3_000_000, monthly_consumption_kwh=None, daytime_ratio=None, roof_area_m2=None
    )
    results = result["results"]
    assert results["price_source"] == "assumption"
    assert results["consumption_source"] == "derived"
    assert results["daytime_ratio_source"] == "assumption"
    assert results["electricity_price_vnd_per_kwh"] == ASSUMPTIONS[
        "default_electricity_price_vnd_per_kwh"
    ]
    # 3_000_000 / 2_500 = 1200 kWh -> (1200 / 30) / 3.8 = 10.526 -> 10.5 kWp
    assert results["capacity_kwp"] == 10.5
    assert results["annual_savings_vnd"] == 14_400_000
    assert results["simple_payback_years"] == 10.9
    assert any("giả định 40%" in warning for warning in result["warnings"])


def test_missing_inputs_return_insufficient_data_not_a_guess():
    result = estimate(
        monthly_bill=None, monthly_consumption_kwh=None, daytime_ratio=None, roof_area_m2=None
    )
    assert result["status"] == "insufficient_data"
    assert result["results"] is None
    assert result["steps"] == []


def test_zero_roof_area_is_disclosed_not_silently_ignored():
    result = estimate(
        monthly_bill=3_000_000, monthly_consumption_kwh=900, daytime_ratio=0.4, roof_area_m2=0
    )
    assert result["results"]["capacity_kwp"] == 8.0
    assert any("Diện tích mái bằng 0" in warning for warning in result["warnings"])
    assert not any("Chưa có diện tích mái" in warning for warning in result["warnings"])


def test_roof_smaller_than_minimum_system_is_disclosed():
    # 1 m2 at 5 m2/kWp allows 0.2 kWp, below the 0.5 kWp floor, so the floor wins
    # and the mismatch must be stated instead of hidden.
    result = estimate(
        monthly_bill=3_000_000, monthly_consumption_kwh=900, daytime_ratio=0.4, roof_area_m2=1
    )
    assert result["results"]["capacity_kwp"] == 0.5
    assert any("vượt giới hạn diện tích mái" in warning for warning in result["warnings"])


def test_zero_daytime_ratio_yields_zero_savings_and_no_payback():
    result = estimate(
        monthly_bill=3_000_000, monthly_consumption_kwh=900, daytime_ratio=0, roof_area_m2=40
    )
    assert result["results"]["annual_savings_vnd"] == 0
    assert result["results"]["simple_payback_years"] is None
    assert any("bằng 0" in warning for warning in result["warnings"])


def test_implausibly_small_consumption_is_flagged():
    result = estimate(
        monthly_bill=None, monthly_consumption_kwh=5, daytime_ratio=0.4, roof_area_m2=None
    )
    assert result["status"] == "ok"
    assert any("dưới 10 kWh" in warning for warning in result["warnings"])
    assert any("vượt 25 năm" in warning for warning in result["warnings"])


@pytest.mark.parametrize("roof", [0, 1, 5, 40, 1000])
def test_capacity_is_always_a_positive_multiple_of_half_a_kwp(roof):
    result = estimate(
        monthly_bill=3_000_000, monthly_consumption_kwh=900, daytime_ratio=0.4, roof_area_m2=roof
    )
    capacity = result["results"]["capacity_kwp"]
    assert capacity >= 0.5
    assert round(capacity * 2) == capacity * 2
