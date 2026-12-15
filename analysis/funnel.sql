-- SQLite. One row per user and event occurrence in events.
-- Cohorts use first visit week and acquisition channel. All are fully mature.
WITH first_visit AS (
  SELECT user_id, MIN(event_time) AS visit_at
  FROM events WHERE event_name = 'visit'
  GROUP BY user_id
),
cohort AS (
  SELECT v.user_id, v.visit_at, MIN(e.channel) AS channel,
         date(v.visit_at, '-' || ((CAST(strftime('%w', v.visit_at) AS INTEGER) + 6) % 7) || ' days') AS week
  FROM first_visit v JOIN events e
    ON e.user_id = v.user_id AND e.event_time = v.visit_at AND e.event_name = 'visit'
  GROUP BY v.user_id, v.visit_at
),
signups AS (
  SELECT c.user_id, MIN(e.event_time) AS signup_at
  FROM cohort c JOIN events e ON e.user_id = c.user_id
  WHERE e.event_name = 'signup' AND e.event_time >= c.visit_at
    AND e.event_time < datetime(c.visit_at, '+24 hours')
  GROUP BY c.user_id
),
flags AS (
  SELECT c.week, c.channel, s.signup_at IS NOT NULL AS signed_up,
         EXISTS (SELECT 1 FROM events e WHERE e.user_id = c.user_id
                 AND e.event_name = 'green_action' AND e.event_time >= s.signup_at
                 AND e.event_time < datetime(s.signup_at, '+24 hours')) AS activated,
         EXISTS (SELECT 1 FROM events e WHERE e.user_id = c.user_id
                 AND e.event_name = 'active'
                 AND date(e.event_time) = date(s.signup_at, '+7 days')) AS returned_d7
  FROM cohort c LEFT JOIN signups s USING (user_id)
)
SELECT week, channel, COUNT(*) AS visitors, SUM(signed_up) AS signups,
       SUM(activated) AS activated, SUM(returned_d7) AS retained
FROM flags
GROUP BY week, channel
ORDER BY week, channel;
