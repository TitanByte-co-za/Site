CREATE TABLE company_role_history (
  id INTEGER PRIMARY KEY,
  target_uid INTEGER NOT NULL,
  actor_uid INTEGER REFERENCES users(id) ON DELETE SET NULL,
  old_role TEXT,
  new_role TEXT NOT NULL CHECK(new_role IN ('super_admin','admin','project_manager','sales','technical','management_readonly')),
  source TEXT NOT NULL CHECK(source IN ('offline_bootstrap','admin_api')),
  created_at TEXT NOT NULL
);
CREATE INDEX company_role_history_target ON company_role_history(target_uid,id);
