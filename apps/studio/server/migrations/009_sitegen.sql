-- 009: Site generator. One website spec (ClientSiteSpec JSON for @aa/sitegen) per client project, with the
-- last 20 saved versions. Uploaded images live on disk in <STUDIO_DATA_DIR>/sites/<site id>/images/, never in
-- the database or the repo. Retention: the client relationship + 1 year; deleted on an erasure request
-- (docs/DATA-MAP.md, RT-SITE). Deleting the client deletes its sites (the image folder is removed by Studio).

CREATE TABLE sites (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  -- One site per project. Optional: a site can start before the project exists.
  project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  -- Starting template: a demo spec id (jeweller, clinic, shop) or "blank".
  template TEXT NOT NULL CHECK (template IN ('jeweller', 'clinic', 'shop', 'blank')),
  spec_json TEXT NOT NULL,
  -- Text that came from the template (taglines, services, FAQ, example items), so the pre-launch checklist
  -- can say what still needs the client's own words. JSON array of strings.
  template_text TEXT NOT NULL DEFAULT '[]',
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX sites_client ON sites(client_id);
CREATE UNIQUE INDEX sites_project ON sites(project_id) WHERE project_id IS NOT NULL;

CREATE TABLE site_versions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  site_id INTEGER NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  version INTEGER NOT NULL,
  spec_json TEXT NOT NULL,
  -- Short reason: "created", "saved", "catalogue import", "restored v3".
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  UNIQUE (site_id, version)
);
CREATE INDEX site_versions_site ON site_versions(site_id);
