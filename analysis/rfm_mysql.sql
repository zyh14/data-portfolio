-- RFM customer segmentation. MySQL 8.0.
-- Source: Daqing Chen (2012), Online Retail II, https://doi.org/10.24432/C5CG6D
-- Import worksheet "Year 2010-2011" into raw_orders. Expected columns:
-- invoice_no VARCHAR; stock_code VARCHAR; customer_id VARCHAR;
-- invoice_time DATETIME; quantity INT; unit_price DECIMAL(12,4).
-- Use ISO dates and normalize numeric-looking customer and stock codes on import.

WITH orders AS (
    SELECT TRIM(invoice_no) AS invoice, TRIM(customer_id) AS customer,
           DATE(invoice_time) AS dt, quantity * unit_price AS amount
    FROM raw_orders
    WHERE quantity > 0 AND unit_price > 0 AND invoice_time IS NOT NULL
      AND TRIM(invoice_no) <> '' AND UPPER(TRIM(invoice_no)) NOT LIKE 'C%'
      AND customer_id IS NOT NULL AND TRIM(customer_id) <> ''
      AND TRIM(stock_code) REGEXP '^[0-9]{5}$'
), snapshot AS (
    SELECT DATE_ADD(MAX(dt), INTERVAL 1 DAY) AS as_of FROM orders
), customers AS (
    SELECT customer, DATEDIFF(as_of, MAX(dt)) AS recency,
           COUNT(DISTINCT invoice) AS frequency, SUM(amount) AS monetary
    FROM orders CROSS JOIN snapshot
    GROUP BY customer, as_of
), scores AS (
    SELECT *,
           NTILE(5) OVER (ORDER BY recency DESC, CAST(customer AS BINARY)) AS r_score,
           NTILE(5) OVER (ORDER BY frequency ASC, CAST(customer AS BINARY)) AS f_score,
           NTILE(5) OVER (ORDER BY monetary ASC, CAST(customer AS BINARY)) AS m_score
    FROM customers
), segments AS (
    SELECT *, CONCAT(r_score >= 4, f_score >= 4, m_score >= 4) AS segment_key
    FROM scores
), totals AS (
    SELECT segment_key, COUNT(*) AS customers, SUM(monetary) AS purchase_amount,
           AVG(recency) AS avg_recency, AVG(frequency) AS avg_orders
    FROM segments GROUP BY segment_key
)
SELECT segment_key, customers, ROUND(purchase_amount, 2) AS purchase_amount,
       ROUND(customers * 100.0 / SUM(customers) OVER (), 1) AS customer_share_pct,
       ROUND(purchase_amount * 100.0 / SUM(purchase_amount) OVER (), 1) AS purchase_share_pct,
       ROUND(avg_recency, 1) AS avg_recency_days, ROUND(avg_orders, 1) AS avg_orders,
       ROUND(purchase_amount / customers, 2) AS purchase_amount_per_customer
FROM totals
ORDER BY purchase_amount DESC;

-- Monthly repeat-customer share, with initial/partial months retained for audit.
WITH activity AS (
    SELECT DISTINCT TRIM(customer_id) AS customer, DATE_FORMAT(invoice_time, '%Y-%m') AS purchase_month
    FROM raw_orders
    WHERE quantity > 0 AND unit_price > 0 AND invoice_time IS NOT NULL
      AND TRIM(invoice_no) <> '' AND UPPER(TRIM(invoice_no)) NOT LIKE 'C%'
      AND customer_id IS NOT NULL AND TRIM(customer_id) <> ''
      AND TRIM(stock_code) REGEXP '^[0-9]{5}$'
), first_seen AS (
    SELECT customer, MIN(purchase_month) AS first_month FROM activity GROUP BY customer
)
SELECT purchase_month, COUNT(*) AS active_customers,
       SUM(purchase_month > first_month) AS repeat_customers,
       ROUND(100.0 * SUM(purchase_month > first_month) / COUNT(*), 1) AS repeat_customer_share_pct
FROM activity JOIN first_seen USING (customer)
GROUP BY purchase_month
ORDER BY purchase_month;
