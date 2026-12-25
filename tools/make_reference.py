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


def extra_case(name, profile, conditions, distances=None):
    # profile: Visierhöhe cm, Einschuss m, Drall mm, Gewicht g, Durchmesser mm, Länge mm, BC, Modell, V0, Einschuss-°C, Einschuss-hPa
    keys = ["sightHeightCm", "zeroRangeM", "twistMm", "weightG", "diameterMm", "lengthMm", "bc", "dragModel", "v0",
            "zeroTempC", "zeroPressureHpa"]
    return {"name": name,
            "profile": {**dict(zip(keys, profile)), "twistRight": True, "v0TempC": 15, "powderSens": 0},
            "conditions": {"humidity": 50, "windSpeed": 0, "windFromDeg": 0, "lookAngleDeg": 0, **conditions},
            **({"distances": distances} if distances else {})}


CASES += [
    extra_case(".22 LR, Unterschall, kurze Distanz", [4, 50, 406, 2.6, 5.7, 12, 0.13, "G1", 330, 15, 1000],
               {"tempC": 5, "pressureHpa": 990, "windSpeed": 3, "windFromDeg": 90}, [50, 100, 150, 200]),
    extra_case(".223 Rem G7, starker Wind, Winter", [6, 100, 203, 4.47, 5.69, 23, 0.17, "G7", 850, 20, 1010],
               {"tempC": -18, "pressureHpa": 1025, "windSpeed": 9, "windFromDeg": 250}),
    extra_case("9,3x62, steil bergauf mit Wind", [5, 100, 360, 18.5, 9.3, 32, 0.36, "G1", 720, 10, 950],
               {"tempC": 12, "pressureHpa": 850, "windSpeed": 5, "windFromDeg": 60, "lookAngleDeg": 42}),
    extra_case(".300 Win Mag, dünne Hochgebirgsluft, steil bergab", [5, 200, 254, 11.7, 7.82, 35, 0.27, "G7", 900, 15, 1000],
               {"tempC": -5, "pressureHpa": 720, "lookAngleDeg": -38}),
    extra_case("6,5 Creedmoor, Hitze, feucht", [4.5, 100, 203, 9.27, 6.71, 34, 0.31, "G7", 820, 15, 1013],
               {"tempC": 36, "pressureHpa": 1005, "humidity": 95, "windSpeed": 6, "windFromDeg": 180}),
    extra_case("Coriolis: Österreich, Schuss nach Nordost", [4.5, 100, 203, 9.27, 6.71, 34, 0.31, "G7", 820, 15, 1013],
               {"tempC": 15, "pressureHpa": 960, "latitudeDeg": 47, "azimuthDeg": 40}),
    extra_case("Coriolis: Österreich, Schuss nach Westen mit Wind", [4.5, 100, 279, 10.9, 7.82, 31.2, 0.223, "G7", 790, 15, 1013],
               {"tempC": 15, "pressureHpa": 960, "windSpeed": 4, "windFromDeg": 270, "latitudeDeg": 47, "azimuthDeg": 270}),
    extra_case("Coriolis: Südhalbkugel, Schuss nach Osten", [4.5, 100, 279, 10.9, 7.82, 31.2, 0.223, "G7", 790, 15, 1013],
               {"tempC": 15, "pressureHpa": 1000, "latitudeDeg": -35, "azimuthDeg": 90}),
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
    shot = Shot(weapon=weapon, ammo=ammo, atmo=atmo, winds=[wind], look_angle=Unit.Degree(c["lookAngleDeg"]),
                latitude=c.get("latitudeDeg"), azimuth=c.get("azimuthDeg"))
    cos_look = math.cos(math.radians(c["lookAngleDeg"]))
    distances = case.get("distances", DISTANCES)
    # py_ballisticcalc tabelliert horizontal; die App rechnet in Schrägentfernung.
    result = calc.fire(shot, Unit.Meter(max(distances) + 50), Unit.Meter(1), raise_range_error=False)
    reached = result.records[-1].distance >> Unit.Meter
    rows = []
    for slant in distances:
        if slant * cos_look > reached:
            break
        row = result.get_at("slant_distance", Unit.Meter(slant))
        rows.append({
            "distance": slant,
            "elevationMrad": -(row.drop_angle >> Unit.MRad),
            "sideCm": row.windage >> Unit.Centimeter,
            "velocity": row.velocity >> Unit.MPS,
            "timeS": row.time,
        })
    return {"name": case["name"], "profile": p, "conditions": c, "rows": rows}


if __name__ == "__main__":
    print(json.dumps([compute(case) for case in CASES], indent=1, ensure_ascii=False))
