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
                    yield (order, str(customer).strip(), time.date().isoformat(), int(quantity) * price_units)

        db.execute("CREATE TABLE orders (invoice TEXT, customer TEXT, day TEXT, amount INTEGER)")
        db.executemany("INSERT INTO orders VALUES (?, ?, ?, ?)", transactions())
    finally:
        workbook.close()
    return source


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
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("workbook", type=Path)
    arguments = parser.parse_args()
    with sqlite3.connect(":memory:") as connection:
        data = analyze(connection, load(connection, arguments.workbook))
    (ROOT / "data" / "rfm.js").write_text(
        "const rfmData = " + json.dumps(data, ensure_ascii=False, indent=2) + ";\n", encoding="utf-8"
    )
    print(data["meta"])

