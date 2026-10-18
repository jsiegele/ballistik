"""Erzeugt test/reference.json mit Referenzwerten aus py_ballisticcalc (nur für Tests, nicht Teil der App).

Quelle: https://github.com/o-murphy/py-ballisticcalc (PyPI: py_ballisticcalc, LGPL-3.0)

Aufruf:  python3 -m venv /tmp/refenv && /tmp/refenv/bin/pip install py_ballisticcalc==3.1.1
         /tmp/refenv/bin/python -I tools/make_reference.py > test/reference.json
"""
import json
import math

from py_ballisticcalc import (Ammo, Atmo, Calculator, DragModel, Shot, TableG1, TableG7,
                              Unit, Weapon, Wind)

CASES = [
    {
        "name": "308 Win 168gr G7, 100 m, Standardbedingungen",
        "profile": {"sightHeightCm": 4.5, "zeroRangeM": 100, "twistMm": 279.4, "twistRight": True,
                    "weightG": 10.886, "diameterMm": 7.823, "lengthMm": 31.2, "bc": 0.223, "dragModel": "G7",
                    "v0": 790, "v0TempC": 15, "powderSens": 0, "zeroTempC": 15, "zeroPressureHpa": 1013.25},
        "conditions": {"tempC": 15, "pressureHpa": 1013.25, "humidity": 0, "windSpeed": 0, "windFromDeg": 0,
                       "lookAngleDeg": 0},
    },
    {
        "name": "308 Win G7, Seitenwind 4 m/s von rechts, kalt, Höhenlage",
        "profile": {"sightHeightCm": 4.5, "zeroRangeM": 100, "twistMm": 279.4, "twistRight": True,
                    "weightG": 10.886, "diameterMm": 7.823, "lengthMm": 31.2, "bc": 0.223, "dragModel": "G7",
                    "v0": 790, "v0TempC": 15, "powderSens": 0, "zeroTempC": 15, "zeroPressureHpa": 1013.25},
        "conditions": {"tempC": -5, "pressureHpa": 900, "humidity": 50, "windSpeed": 4, "windFromDeg": 90,
                       "lookAngleDeg": 0},
    },
    {
        "name": "7x64 162gr G1, 200 m Fleck, Wind schräg von links vorn",
        "profile": {"sightHeightCm": 5, "zeroRangeM": 200, "twistMm": 220, "twistRight": True,
                    "weightG": 10.5, "diameterMm": 7.21, "lengthMm": 32, "bc": 0.45, "dragModel": "G1",
                    "v0": 830, "v0TempC": 15, "powderSens": 0, "zeroTempC": 10, "zeroPressureHpa": 980},
        "conditions": {"tempC": 25, "pressureHpa": 960, "humidity": 70, "windSpeed": 3, "windFromDeg": 300,
                       "lookAngleDeg": 0},
    },
    {
        "name": "308 Win G7, Bergabschuss 25°",
        "profile": {"sightHeightCm": 4.5, "zeroRangeM": 100, "twistMm": 279.4, "twistRight": True,
                    "weightG": 10.886, "diameterMm": 7.823, "lengthMm": 31.2, "bc": 0.223, "dragModel": "G7",
                    "v0": 790, "v0TempC": 15, "powderSens": 0, "zeroTempC": 15, "zeroPressureHpa": 1013.25},
        "conditions": {"tempC": 15, "pressureHpa": 1013.25, "humidity": 0, "windSpeed": 0, "windFromDeg": 0,
                       "lookAngleDeg": -25},
    },
]
DISTANCES = [100, 200, 300, 400, 500, 600, 800, 1000]


def weapon_and_ammo(p):
    table = TableG7 if p["dragModel"] == "G7" else TableG1
    twist = p["twistMm"] / 25.4 * (1 if p["twistRight"] else -1)
    dm = DragModel(p["bc"], table, Unit.Gram(p["weightG"]), Unit.Millimeter(p["diameterMm"]),
                   Unit.Millimeter(p["lengthMm"]))
    ammo = Ammo(dm, Unit.MPS(p["v0"]), Unit.Celsius(p["v0TempC"]))
    weapon = Weapon(sight_height=Unit.Centimeter(p["sightHeightCm"]), twist=Unit.Inch(twist))
    return weapon, ammo


def compute(case):
    p, c = case["profile"], case["conditions"]
    weapon, ammo = weapon_and_ammo(p)
    calc = Calculator()
    zero_atmo = Atmo(altitude=0, pressure=Unit.hPa(p["zeroPressureHpa"]),
                     temperature=Unit.Celsius(p["zeroTempC"]), humidity=0)
    calc.set_weapon_zero(Shot(weapon=weapon, ammo=ammo, atmo=zero_atmo), Unit.Meter(p["zeroRangeM"]))

    atmo = Atmo(altitude=0, pressure=Unit.hPa(c["pressureHpa"]), temperature=Unit.Celsius(c["tempC"]),
                humidity=c["humidity"])
    wind = Wind(Unit.MPS(c["windSpeed"]), Unit.Degree((c["windFromDeg"] + 180) % 360))
    shot = Shot(weapon=weapon, ammo=ammo, atmo=atmo, winds=[wind], look_angle=Unit.Degree(c["lookAngleDeg"]))
    cos_look = math.cos(math.radians(c["lookAngleDeg"]))
    # py_ballisticcalc tabelliert horizontal; die App rechnet in Schrägentfernung.
    result = calc.fire(shot, Unit.Meter(max(DISTANCES) + 50), Unit.Meter(1), raise_range_error=False)
    reached = result.records[-1].distance >> Unit.Meter
    rows = []
    for slant in DISTANCES:
        if slant * cos_look > reached:
            break
        row = result.get_at("slant_distance", Unit.Meter(slant))
        rows.append({
            "distance": slant,
            "elevationMrad": -(row.drop_angle >> Unit.MRad),
            "windageMrad": -(row.windage_angle >> Unit.MRad),
            "velocity": row.velocity >> Unit.MPS,
            "timeS": row.time,
        })
    return {"name": case["name"], "profile": p, "conditions": c, "rows": rows}


if __name__ == "__main__":
    print(json.dumps([compute(case) for case in CASES], indent=1, ensure_ascii=False))
