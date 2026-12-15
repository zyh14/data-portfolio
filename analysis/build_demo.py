"""Recreate the published dashboard data from deterministic synthetic events."""
from datetime import date, datetime, timedelta
import json
from pathlib import Path
from random import Random
import sqlite3

SITE = Path(__file__).resolve().parents[1]
START = date(2025, 7, 7)
CHANNELS = {
    "community": (96, 0.51, 0.65, 0.36),
    "content": (142, 0.39, 0.57, 0.28),
    "paid": (182, 0.33, 0.38, 0.21),
}


def events():
    rng = Random(42)
    user = 0
    for week in range(8):
        for channel, (volume, signup, activation, retention) in CHANNELS.items():
            for _ in range(volume + 9 * week + rng.randrange(20)):
                user += 1
                day = START + timedelta(days=7 * week + rng.randrange(7))
                visit = datetime.combine(day, datetime.min.time()) + timedelta(hours=rng.randrange(8, 19))
                yield (user, channel, "visit", visit.isoformat(sep=" "))
                if rng.random() >= signup + 0.006 * week:
                    continue
                joined = visit + timedelta(minutes=rng.randrange(2, 145))
                yield (user, channel, "signup", joined.isoformat(sep=" "))
                if rng.random() < activation + 0.012 * week:
                    acted = joined + timedelta(minutes=rng.randrange(1, 900))
                    yield (user, channel, "green_action", acted.isoformat(sep=" "))
                if rng.random() < retention + 0.008 * week:
                    returned = joined + timedelta(days=7)
                    yield (user, channel, "active", returned.isoformat(sep=" "))


def main():
    with sqlite3.connect(":memory:") as db:
        db.row_factory = sqlite3.Row
        db.execute("CREATE TABLE events (user_id INTEGER, channel TEXT, event_name TEXT, event_time TEXT)")
        db.executemany("INSERT INTO events VALUES (?, ?, ?, ?)", events())
        db.execute("CREATE INDEX user_events ON events(user_id, event_name, event_time)")
        sql = (SITE / "analysis" / "funnel.sql").read_text(encoding="utf-8-sig")
        rows = [dict(row) for row in db.execute(sql)]
    assert len(rows) == 24
    assert all(0 <= r["activated"] <= r["signups"] <= r["visitors"] and 0 <= r["retained"] <= r["signups"] for r in rows)
    payload = json.dumps(rows, ensure_ascii=False, indent=2)
    (SITE / "data" / "growth.js").write_text("const growthData = " + payload + ";\n", encoding="utf-8")
    print(f"Published {len(rows)} weekly cohorts; {sum(r['visitors'] for r in rows)} synthetic visitors.")


if __name__ == "__main__":
    main()
