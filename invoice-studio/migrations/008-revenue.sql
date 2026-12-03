CREATE TABLE revenue_contacts (
  id INTEGER PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  created_at INTEGER NOT NULL,
  promotion_allowed INTEGER NOT NULL DEFAULT 0 CHECK(promotion_allowed IN (0,1)),
  suppressed INTEGER NOT NULL DEFAULT 0 CHECK(suppressed IN (0,1))
);
CREATE TABLE revenue_preferences (
  id INTEGER PRIMARY KEY,
  contact_id INTEGER NOT NULL REFERENCES revenue_contacts(id),
  at INTEGER NOT NULL,
  allowed INTEGER NOT NULL CHECK(allowed IN (0,1)),
  source TEXT NOT NULL,
  notice_version TEXT NOT NULL
);
CREATE TABLE revenue_leads (
  id TEXT PRIMARY KEY,
  contact_id INTEGER NOT NULL REFERENCES revenue_contacts(id),
  service TEXT NOT NULL,
  requirement TEXT NOT NULL,
  source TEXT NOT NULL,
  received_at INTEGER NOT NULL
);
CREATE TABLE revenue_opportunities (
  lead_id TEXT PRIMARY KEY REFERENCES revenue_leads(id),
  stage TEXT NOT NULL,
  owner TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE revenue_events (
  id INTEGER PRIMARY KEY,
  key TEXT UNIQUE NOT NULL,
  type TEXT NOT NULL,
  contact_id INTEGER REFERENCES revenue_contacts(id),
  subject TEXT NOT NULL,
  happened_at INTEGER NOT NULL,
  data TEXT NOT NULL CHECK(json_valid(data))
);
CREATE INDEX revenue_event_subject ON revenue_events(contact_id,subject,type,id);
CREATE TABLE revenue_jobs (
  id INTEGER PRIMARY KEY,
  event_id INTEGER NOT NULL REFERENCES revenue_events(id),
  workflow TEXT NOT NULL,
  step INTEGER NOT NULL,
  due_at INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','complete','cancelled','dead')),
  attempts INTEGER NOT NULL DEFAULT 0,
  result TEXT,
  UNIQUE(event_id,workflow,step)
);
CREATE INDEX revenue_job_due ON revenue_jobs(status,due_at,id);
CREATE TABLE revenue_outbox (
  job_id INTEGER PRIMARY KEY REFERENCES revenue_jobs(id),
  channel TEXT NOT NULL,
  purpose TEXT NOT NULL,
  template TEXT NOT NULL,
  outcome TEXT NOT NULL,
  processed_at INTEGER NOT NULL
);
CREATE TABLE revenue_audit (
  id INTEGER PRIMARY KEY,
  at INTEGER NOT NULL,
  action TEXT NOT NULL,
  reference TEXT NOT NULL,
  actor TEXT NOT NULL
);
CREATE TABLE revenue_settings (key TEXT PRIMARY KEY,value TEXT NOT NULL);
CREATE TABLE revenue_scores (
  contact_id INTEGER PRIMARY KEY REFERENCES revenue_contacts(id),
  score INTEGER NOT NULL CHECK(score BETWEEN 0 AND 100),
  updated_at INTEGER NOT NULL
);
CREATE TABLE revenue_funnel (
  day TEXT NOT NULL,
  service TEXT NOT NULL,
  event TEXT NOT NULL,
  total INTEGER NOT NULL,
  PRIMARY KEY(day,service,event)
);
