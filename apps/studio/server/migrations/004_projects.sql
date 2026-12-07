-- 004: Projects, milestones and checklist tasks. Project notes live in the activity timeline.

CREATE TABLE projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE RESTRICT,
  quote_id INTEGER REFERENCES quotes(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('starter_website', 'growth_website', 'custom_website', 'catalogue_site', 'onboarding', 'ads_setup', 'growth_retainer', 'care_plan')),
  status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'active', 'on_hold', 'review', 'done', 'cancelled')),
  start_date TEXT,
  due_date TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX projects_client ON projects(client_id);
CREATE INDEX projects_status ON projects(status);

CREATE TABLE project_milestones (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  due_date TEXT,
  done INTEGER NOT NULL DEFAULT 0 CHECK (done IN (0, 1)),
  position INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX project_milestones_project ON project_milestones(project_id);

CREATE TABLE project_tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  -- Checklist the task came from (template title), or '' for a one-off task.
  section TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL,
  done INTEGER NOT NULL DEFAULT 0 CHECK (done IN (0, 1)),
  done_at TEXT,
  position INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX project_tasks_project ON project_tasks(project_id);

ALTER TABLE activities ADD COLUMN project_id INTEGER REFERENCES projects(id) ON DELETE CASCADE;
CREATE INDEX activities_project ON activities(project_id);
