"""Illustrative calculation assumptions and the estimator.

Every number used by the estimator lives here, is returned to the client with the
result, and is labelled as illustrative. Nothing here is a market average, an
engineering result, or a financial promise.
"""

from typing import Any

LABEL = "Dữ liệu minh họa – cần xác minh bằng khảo sát và báo giá thực tế."

ASSUMPTIONS: dict[str, float] = {
    "specific_yield_kwh_per_kwp_day": 3.8,
    "system_cost_vnd_per_kwp": 15_000_000,
    "roof_area_m2_per_kwp": 5.0,
    "default_electricity_price_vnd_per_kwh": 2_500,
    "default_daytime_ratio": 0.4,
}

ASSUMPTION_META: dict[str, dict[str, str]] = {
    "specific_yield_kwh_per_kwp_day": {
        "label": "Sản lượng ước tính",
        "unit": "kWh/kWp/ngày",
        "note": "Giá trị minh họa trung bình; sản lượng thực tế phụ thuộc hướng mái, độ dốc, che bóng và thiết bị.",
    },
    "system_cost_vnd_per_kwp": {
        "label": "Suất đầu tư",
        "unit": "VND/kWp",
        "note": "Giá minh họa để thử nghiệm so sánh; không phải báo giá thị trường.",
    },
    "roof_area_m2_per_kwp": {
        "label": "Diện tích mái cần thiết",
        "unit": "m²/kWp",
        "note": "Ước tính theo tấm pin phổ thông; bố trí thực tế cần khảo sát.",
    },
    "default_electricity_price_vnd_per_kwh": {
        "label": "Giá điện giả định",
        "unit": "VND/kWh",
        "note": "Chỉ dùng khi người dùng không nhập đủ hóa đơn và sản lượng để tự tính giá điện bình quân.",
    },
    "default_daytime_ratio": {
        "label": "Tỷ lệ dùng điện ban ngày giả định",
        "unit": "%",
        "note": "Chỉ dùng khi người dùng không nhập tỷ lệ sử dụng ban ngày.",
    },
}

LIMITATIONS = [
    "Kết quả là ước tính sơ bộ, không phải thiết kế kỹ thuật hay khuyến nghị đầu tư.",
    "Chưa tính suy giảm tấm pin theo năm, lãi vay, thuế, chi phí bảo trì và thay thế thiết bị.",
    "Chưa tính chính sách bán điện dư lên lưới; giả định toàn bộ điện dư không được thanh toán.",
    "Công suất đề xuất chưa xét kết cấu mái, hướng mái, che bóng và giới hạn của đồng hồ điện.",
    "Công suất được làm tròn theo bước 0,5 kWp nên có thể lệch nhẹ so với phép chia chính xác.",
]

INSUFFICIENT_MESSAGE = (
    "Chưa đủ dữ liệu để ước tính hiệu quả đầu tư. Bạn cần bổ sung thông tin "
    "hoặc nhận tư vấn khảo sát từ đơn vị chuyên môn."
)


def _money(value: float) -> int:
    return int(round(value))


def estimate(
    *,
    monthly_bill: float | None,
    monthly_consumption_kwh: float | None,
    daytime_ratio: float | None,
    roof_area_m2: float | None,
) -> dict[str, Any]:
    assumptions_used = [
        {"key": key, "value": value, **ASSUMPTION_META[key]} for key, value in ASSUMPTIONS.items()
    ]
    inputs = {
        "monthly_bill_vnd": monthly_bill,
        "monthly_consumption_kwh": monthly_consumption_kwh,
        "daytime_ratio": daytime_ratio,
        "roof_area_m2": roof_area_m2,
    }
    warnings: list[str] = []

    if not monthly_bill and not monthly_consumption_kwh:
        return {
            "status": "insufficient_data",
            "message": INSUFFICIENT_MESSAGE,
            "label": LABEL,
            "inputs": inputs,
            "assumptions": assumptions_used,
            "steps": [],
            "results": None,
            "warnings": warnings,
            "limitations": LIMITATIONS,
        }

    price_source = "derived"
    if monthly_bill and monthly_consumption_kwh and monthly_consumption_kwh > 0:
        electricity_price = monthly_bill / monthly_consumption_kwh
    else:
        electricity_price = ASSUMPTIONS["default_electricity_price_vnd_per_kwh"]
        price_source = "assumption"

    consumption = monthly_consumption_kwh
    consumption_source = "user"
    if not consumption and monthly_bill:
        consumption = monthly_bill / electricity_price
        consumption_source = "derived"
        warnings.append(
            "Sản lượng điện tiêu thụ được suy ra từ hóa đơn và giá điện giả định."
        )

    ratio = daytime_ratio if daytime_ratio is not None else ASSUMPTIONS["default_daytime_ratio"]
    ratio_source = "user" if daytime_ratio is not None else "assumption"
    if ratio_source == "assumption":
        warnings.append("Tỷ lệ sử dụng điện ban ngày đang dùng giá trị giả định 40%.")

    if price_source == "assumption":
        warnings.append(
            "Giá điện bình quân đang dùng giá trị giả định 2.500 VND/kWh vì thiếu hóa đơn hoặc sản lượng."
        )
    if electricity_price <= 0:
        warnings.append("Giá điện tính được bằng 0 nên không thể ước tính tiết kiệm.")
    if consumption is not None and consumption < 10:
        warnings.append(
            "Sản lượng tiêu thụ dưới 10 kWh/tháng là bất thường; kết quả ước tính có thể không có ý nghĩa."
        )
    if ratio == 0:
        warnings.append(
            "Tỷ lệ dùng điện ban ngày bằng 0 nên tiết kiệm ước tính bằng 0 và thời gian hoàn vốn không xác định."
        )

    yield_daily = ASSUMPTIONS["specific_yield_kwh_per_kwp_day"]
    capacity_from_usage = (consumption / 30) / yield_daily
    capacity_from_roof = None
    if roof_area_m2:
        capacity_from_roof = roof_area_m2 / ASSUMPTIONS["roof_area_m2_per_kwp"]

    capacity = capacity_from_usage
    limited_by = "nhu cầu sử dụng điện"
    if capacity_from_roof is not None and capacity_from_roof < capacity:
        capacity = capacity_from_roof
        limited_by = "diện tích mái"
    if roof_area_m2 is None:
        warnings.append(
            "Chưa có diện tích mái nên công suất đề xuất chỉ dựa trên nhu cầu sử dụng điện."
        )
    elif roof_area_m2 == 0:
        warnings.append("Diện tích mái bằng 0 nên không được dùng để giới hạn công suất.")

    capacity = max(0.5, round(capacity * 2) / 2)
    if capacity_from_roof is not None and capacity_from_roof < 0.5:
        warnings.append(
            "Diện tích mái nhỏ hơn mức cần cho hệ tối thiểu 0,5 kWp; công suất đề xuất "
            "vì vậy vượt giới hạn diện tích mái thực tế. Cần khảo sát trước khi quyết định."
        )
    annual_production = capacity * yield_daily * 365
    annual_consumption = consumption * 12
    daytime_load = annual_consumption * ratio
    self_consumed = min(annual_production, daytime_load)
    annual_savings = self_consumed * electricity_price
    investment = capacity * ASSUMPTIONS["system_cost_vnd_per_kwp"]
    payback = investment / annual_savings if annual_savings > 0 else None
    if payback is not None and payback > 25:
        warnings.append(
            "Thời gian hoàn vốn đơn giản vượt 25 năm; con số này chỉ mang tính minh họa, không phải khuyến nghị."
        )

    steps = [
        {
            "label": "Giá điện bình quân",
            "expression": (
                f"{_money(monthly_bill):,} VND ÷ {monthly_consumption_kwh:,.0f} kWh".replace(",", ".")
                if price_source == "derived"
                else "Giá trị giả định 2.500 VND/kWh"
            ),
            "result": f"{_money(electricity_price):,} VND/kWh".replace(",", "."),
        },
        {
            "label": "Công suất đề xuất",
            "expression": (
                f"({consumption:,.0f} kWh ÷ 30 ngày) ÷ {yield_daily} kWh/kWp/ngày"
                + (f", giới hạn bởi {roof_area_m2:,.0f} m² mái" if capacity_from_roof is not None else "")
            ).replace(",", "."),
            "result": f"{capacity:,.1f} kWp (giới hạn bởi {limited_by})".replace(",", "."),
        },
        {
            "label": "Sản lượng năm (ước tính)",
            "expression": f"{capacity:,.1f} kWp × {yield_daily} kWh/kWp/ngày × 365".replace(",", "."),
            "result": f"{annual_production:,.0f} kWh/năm".replace(",", "."),
        },
        {
            "label": "Điện tự dùng",
            "expression": f"min(sản lượng, {annual_consumption:,.0f} kWh × {ratio:.0%})".replace(",", "."),
            "result": f"{self_consumed:,.0f} kWh/năm".replace(",", "."),
        },
        {
            "label": "Tiết kiệm tiền điện (ước tính)",
            "expression": f"{self_consumed:,.0f} kWh × {_money(electricity_price):,} VND/kWh".replace(",", "."),
            "result": f"{_money(annual_savings):,} VND/năm".replace(",", "."),
        },
        {
            "label": "Suất đầu tư tham chiếu",
            "expression": (
                f"{capacity:,.1f} kWp × {ASSUMPTIONS['system_cost_vnd_per_kwp']:,} VND/kWp"
            ).replace(",", "."),
            "result": f"{_money(investment):,} VND".replace(",", "."),
        },
        {
            "label": "Thời gian hoàn vốn đơn giản (chưa chiết khấu)",
            "expression": "suất đầu tư ÷ tiết kiệm năm",
            "result": f"{payback:,.1f} năm" if payback else "Không xác định",
        },
    ]

    return {
        "status": "ok",
        "message": None,
        "label": LABEL,
        "inputs": inputs,
        "assumptions": assumptions_used,
        "steps": steps,
        "results": {
            "electricity_price_vnd_per_kwh": _money(electricity_price),
            "price_source": price_source,
            "consumption_source": consumption_source,
            "daytime_ratio": ratio,
            "daytime_ratio_source": ratio_source,
            "capacity_kwp": capacity,
            "capacity_limited_by": limited_by,
            "annual_production_kwh": _money(annual_production),
            "self_consumed_kwh": _money(self_consumed),
            "annual_savings_vnd": _money(annual_savings),
            "estimated_investment_vnd": _money(investment),
            "simple_payback_years": round(payback, 1) if payback else None,
        },
        "warnings": warnings,
        "limitations": LIMITATIONS,
    }
