"""Build aggregate RFM results using the UCI workbook and Python/SQLite.

Usage: python analysis/build_rfm.py path/to/online_retail_II.xlsx
Requires openpyxl. Only aggregated results are exported.
"""
from datetime import datetime
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path
import argparse
import json
import re
import sqlite3

from openpyxl import load_workbook

ROOT = Path(__file__).resolve().parents[1]
HEADERS = ("Invoice", "StockCode", "Description", "Quantity", "InvoiceDate", "Price", "Customer ID", "Country")
GROUPS = {
    "111": "重要价值客户", "011": "重要保持客户",
    "101": "重要发展客户", "001": "重要挽留客户",
    "110": "一般价值客户", "010": "一般保持客户",
    "100": "一般发展客户", "000": "一般挽留客户",
}


def load(db, path):
    workbook = load_workbook(path, read_only=True, data_only=True)
    source = 0
    try:
        rows = workbook["Year 2010-2011"].values
        if tuple(str(v).strip() for v in next(rows)) != HEADERS:
            raise ValueError("Unexpected workbook column order.")

        def transactions():
            nonlocal source
            for invoice, stock, _, quantity, time, price, customer, _ in rows:
                if not any(value is not None for value in (invoice, stock, quantity, time, price, customer)):
                    continue
                source += 1
                order = str(invoice).strip()
                item = str(stock).strip()
                if (invoice is None or not order or order.upper().startswith("C")
                        or not re.fullmatch(r"[0-9]{5}", item)
                        or customer is None or not str(customer).strip()
                        or not isinstance(time, datetime) or not quantity or quantity <= 0
                        or not price or price <= 0):
                    continue
                price_units = int((Decimal(str(price)) * 10000).quantize(Decimal(1), rounding=ROUND_HALF_UP))
                if price_units > 0:
                    yield (order, str(customer).strip(), time.date().isoformat(), time.hour, int(quantity) * price_units)

        db.execute("CREATE TABLE orders (invoice TEXT, customer TEXT, day TEXT, hour INTEGER, amount INTEGER)")
        db.executemany("INSERT INTO orders VALUES (?, ?, ?, ?, ?)", transactions())
    finally:
        workbook.close()
    return source


def cohort_retention(db):
    # Exclude the last, incomplete month. M0 is the first observed purchase.
    rows = db.execute("""
        WITH activity AS (
          SELECT DISTINCT customer, substr(day,1,7) AS month FROM orders
          WHERE day < '2011-12-01'
        ), cohorts AS (
          SELECT customer, MIN(month) AS origin FROM activity GROUP BY customer
        )
        SELECT origin, month, COUNT(*) AS buyers FROM activity
        JOIN cohorts USING(customer) GROUP BY origin, month ORDER BY origin, month
    """)
    calendar = ["2010-12"] + [f"2011-{month:02d}" for month in range(1, 12)]
    counts = [[0] * (len(calendar) - i) for i in range(len(calendar))]
    for origin, month, buyers in rows:
        index = calendar.index(origin)
        counts[index][calendar.index(month) - index] = buyers
    for month_index, month in enumerate(calendar):
        active = db.execute("SELECT COUNT(DISTINCT customer) FROM orders WHERE substr(day,1,7) = ?", (month,)).fetchone()[0]
        assert sum(counts[i][month_index - i] for i in range(month_index + 1)) == active
    return counts


def hourly_activity(db):
    rows = db.execute("""
        SELECT CAST(substr(day,6,2) AS INTEGER), hour, COUNT(DISTINCT invoice),
               COUNT(DISTINCT customer), SUM(amount)
        FROM orders WHERE day >= '2011-01-01' AND day < '2011-12-01'
        GROUP BY substr(day,1,7), hour
    """)
    matrix = [[[0, 0, 0] for _ in range(24)] for _ in range(11)]
    for month, hour, orders, buyers, amount in rows:
        matrix[month - 1][hour] = [orders, buyers, round(amount / 10000, 2)]
    return matrix


def analyze(db, source):
    db.row_factory = sqlite3.Row
    db.execute("""
        CREATE TEMP TABLE scored AS
        WITH snapshot AS (SELECT date(MAX(day), '+1 day') AS as_of FROM orders),
        customer_totals AS (
          SELECT customer, CAST(julianday(as_of)-julianday(MAX(day)) AS INTEGER) AS r,
                 COUNT(DISTINCT invoice) AS f, SUM(amount) AS m
          FROM orders CROSS JOIN snapshot GROUP BY customer, as_of
        ),
        ranks AS (
          SELECT *,
            NTILE(5) OVER (ORDER BY r DESC, customer COLLATE BINARY) AS r_score,
            NTILE(5) OVER (ORDER BY f, customer COLLATE BINARY) AS f_score,
            NTILE(5) OVER (ORDER BY m, customer COLLATE BINARY) AS m_score
          FROM customer_totals
        )
        SELECT *, (r_score >= 4) || (f_score >= 4) || (m_score >= 4) AS segment FROM ranks
    """)
    db.execute("CREATE INDEX customer_month ON orders(customer, day)")
    metadata = dict(db.execute("""
        SELECT COUNT(*) AS clean, COUNT(DISTINCT customer) AS customers,
               COUNT(DISTINCT invoice) AS orders, ROUND(SUM(amount)/10000.0, 2) AS sales,
               MIN(day) AS start, MAX(day) AS end, date(MAX(day), '+1 day') AS snapshot
        FROM orders
    """).fetchone())
    segments = {
        row["segment"]: dict(row) for row in db.execute("""
            SELECT segment, COUNT(*) AS customers, ROUND(SUM(m)/10000.0, 2) AS sales,
                   ROUND(AVG(r), 1) AS days, ROUND(AVG(f), 1) AS frequency,
                   ROUND(AVG(CAST(m AS REAL)) / 10000, 2) AS perCustomer
            FROM scored GROUP BY segment
        """)
    }
    months = [dict(row) for row in db.execute("""
        WITH activity AS (SELECT DISTINCT customer, substr(day,1,7) AS month FROM orders),
        first_seen AS (SELECT customer, MIN(month) AS first_month FROM activity GROUP BY customer)
        SELECT month, COUNT(*) AS active, SUM(month > first_month) AS repeat_customers
        FROM activity JOIN first_seen USING (customer)
        GROUP BY month ORDER BY month
    """)]
    assert set(segments) == set(GROUPS)
    assert sum(segment["customers"] for segment in segments.values()) == metadata["customers"]
    assert abs(sum(segment["sales"] for segment in segments.values()) - metadata["sales"]) < .05
    assert all(0 <= month["repeat_customers"] <= month["active"] for month in months)
    return {
        "meta": {**metadata, "source": source},
        "segments": [{"name": name, **segments[code]} for code, name in GROUPS.items()],
        "months": months,
        "cohorts": cohort_retention(db),
        "hourly": hourly_activity(db),
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("workbook", type=Path)
    arguments = parser.parse_args()
    with sqlite3.connect(":memory:") as connection:
        data = analyze(connection, load(connection, arguments.workbook))
    (ROOT / "data" / "rfm.js").write_text(
        "const rfmData = " + json.dumps(data, ensure_ascii=False) + ";\n", encoding="utf-8"
    )
    print(data["meta"])

