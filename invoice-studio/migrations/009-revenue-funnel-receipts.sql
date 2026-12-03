CREATE TABLE revenue_funnel_receipts (
  day TEXT NOT NULL,
  service TEXT NOT NULL,
  event TEXT NOT NULL,
  event_key TEXT NOT NULL,
  PRIMARY KEY(day,service,event,event_key)
);
