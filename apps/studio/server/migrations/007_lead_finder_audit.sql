-- 007: Lead finder (OpenStreetMap / Google Places) and website audits.
--
-- 1. Leads accept the new source 'osm' (OpenStreetMap). SQLite cannot change a CHECK constraint in place, so
--    the leads table is rebuilt with the same columns, order and constraints. Migrations run inside a
--    transaction with foreign keys on, so dropping the old table would cascade-delete the lead timeline
--    (activities.lead_id ON DELETE CASCADE). The timeline rows are copied aside first and put back with
--    their ids, and the AUTOINCREMENT counter is carried over so deleted lead ids are never reused.
-- 2. finder_searches / finder_results: a cache of finder searches. Reused for 24 hours per query, purged
--    after 30 days (Google Places content may not be kept longer; see docs/DATA-MAP.md RT-FINDER).
-- 3. site_audits: website audit queue and reports. Signals and the score only, never page content.

CREATE TABLE leads_007 (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_name TEXT NOT NULL,
  contact_name TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  industry TEXT NOT NULL DEFAULT '',
  website TEXT NOT NULL DEFAULT '',
  instagram TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT 'other' CHECK (source IN ('walk_in', 'referral', 'instagram', 'google_maps', 'osm', 'website_form', 'cold_call', 'whatsapp', 'other')),
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'audit_sent', 'follow_up', 'won', 'lost')),
  follow_up_date TEXT,
  notes TEXT NOT NULL DEFAULT '',
  -- Consent fields, filled when the lead came from the website form (Netlify Forms CSV import).
  consent_service INTEGER CHECK (consent_service IN (0, 1)),
  consent_marketing INTEGER CHECK (consent_marketing IN (0, 1)),
  notice_version TEXT NOT NULL DEFAULT '',
  submitted_at TEXT NOT NULL DEFAULT '',
  source_page TEXT NOT NULL DEFAULT '',
  form_name TEXT NOT NULL DEFAULT '',
  client_id INTEGER REFERENCES clients(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'warm' CHECK (priority IN ('hot', 'warm', 'cold')),
  tags TEXT NOT NULL DEFAULT '',
  source_ref TEXT NOT NULL DEFAULT '',
  website_score INTEGER CHECK (website_score IS NULL OR (website_score BETWEEN 0 AND 100)),
  first_contacted_on TEXT,
  last_contacted_at TEXT,
  contact_count INTEGER NOT NULL DEFAULT 0 CHECK (contact_count >= 0),
  whatsapp_opt_in_at TEXT,
  do_not_contact INTEGER NOT NULL DEFAULT 0 CHECK (do_not_contact IN (0, 1)),
  lost_reason TEXT NOT NULL DEFAULT '',
  marketing_withdrawn_at TEXT
);

INSERT INTO leads_007 (
  id, business_name, contact_name, phone, email, city, industry, website, instagram, source, status, follow_up_date, notes,
  consent_service, consent_marketing, notice_version, submitted_at, source_page, form_name, client_id, created_at, updated_at,
  priority, tags, source_ref, website_score, first_contacted_on, last_contacted_at, contact_count, whatsapp_opt_in_at,
  do_not_contact, lost_reason, marketing_withdrawn_at
)
SELECT
  id, business_name, contact_name, phone, email, city, industry, website, instagram, source, status, follow_up_date, notes,
  consent_service, consent_marketing, notice_version, submitted_at, source_page, form_name, client_id, created_at, updated_at,
  priority, tags, source_ref, website_score, first_contacted_on, last_contacted_at, contact_count, whatsapp_opt_in_at,
  do_not_contact, lost_reason, marketing_withdrawn_at
FROM leads;

-- Keep the lead timeline and the id counter while the old table goes.
CREATE TEMP TABLE activities_keep_007 AS SELECT * FROM main.activities WHERE lead_id IS NOT NULL;
CREATE TEMP TABLE leads_seq_007 AS SELECT COALESCE(MAX(seq), 0) AS seq FROM main.sqlite_sequence WHERE name = 'leads';

DROP TABLE leads;
ALTER TABLE leads_007 RENAME TO leads;

INSERT INTO main.activities SELECT * FROM temp.activities_keep_007;
DELETE FROM main.sqlite_sequence WHERE name = 'leads';
INSERT INTO main.sqlite_sequence (name, seq)
  SELECT 'leads', MAX((SELECT seq FROM temp.leads_seq_007), COALESCE((SELECT MAX(id) FROM main.leads), 0));
DROP TABLE temp.activities_keep_007;
DROP TABLE temp.leads_seq_007;

CREATE INDEX leads_status ON leads(status);
CREATE INDEX leads_follow_up ON leads(follow_up_date);
CREATE INDEX leads_status_follow_up ON leads(status, follow_up_date);
CREATE INDEX leads_priority_status ON leads(priority, status);
CREATE INDEX leads_not_contacted ON leads(status, contact_count);
-- Finder de-duplication looks leads up by their finder reference ("osm:node/123", "google:ChIJ...").
CREATE INDEX leads_source_ref ON leads(source_ref);

-- One row per search actually sent to OpenStreetMap or Google. cache_key = sha256 of the normalised query.
CREATE TABLE finder_searches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cache_key TEXT NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('osm', 'google')),
  category TEXT NOT NULL,
  -- The owner's own search text (a locality name), or '' for a map point.
  area TEXT NOT NULL DEFAULT '',
  -- Centre of the search (from Nominatim for a place name) and the radius in metres (max 5 km).
  lat REAL NOT NULL,
  lon REAL NOT NULL,
  radius_m INTEGER NOT NULL CHECK (radius_m BETWEEN 100 AND 5000),
  place_label TEXT NOT NULL DEFAULT '',
  result_count INTEGER NOT NULL DEFAULT 0,
  -- 1 when the source had more than the 200-result cap.
  truncated INTEGER NOT NULL DEFAULT 0 CHECK (truncated IN (0, 1)),
  searched_at TEXT NOT NULL
);
CREATE INDEX finder_searches_key ON finder_searches(cache_key, searched_at);
CREATE INDEX finder_searches_at ON finder_searches(searched_at);

-- Results of a search, as returned by the source (business listings). Purged with the search after 30 days.
CREATE TABLE finder_results (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  search_id INTEGER NOT NULL REFERENCES finder_searches(id) ON DELETE CASCADE,
  -- "osm:node/123" or "google:<place_id>"
  ref TEXT NOT NULL,
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  website TEXT NOT NULL DEFAULT '',
  instagram TEXT NOT NULL DEFAULT '',
  lat REAL,
  lon REAL,
  UNIQUE (search_id, ref)
);

-- Place-name lookups (Nominatim), so the same area is not geocoded twice. Purged after 30 days.
CREATE TABLE finder_geocodes (
  query_key TEXT PRIMARY KEY,
  lat REAL NOT NULL,
  lon REAL NOT NULL,
  label TEXT NOT NULL DEFAULT '',
  fetched_at TEXT NOT NULL
);

-- Website audits: one row per check of one URL. lead_id is kept when the audit was run for a lead.
CREATE TABLE site_audits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  url TEXT NOT NULL,
  final_url TEXT NOT NULL DEFAULT '',
  lead_id INTEGER REFERENCES leads(id) ON DELETE SET NULL,
  -- Groups the audits of one bulk run ('' for a single audit).
  batch TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'running', 'done', 'failed')),
  score INTEGER CHECK (score IS NULL OR (score BETWEEN 0 AND 100)),
  -- JSON: [{ id, group, status, title, detail, cost, fix, weight }]. Measured facts only, no page content.
  findings TEXT NOT NULL DEFAULT '[]',
  -- JSON: status code, timings, sizes, redirect count.
  metrics TEXT NOT NULL DEFAULT '{}',
  -- Why the check could not run (site down, blocked address, robots.txt), plain English.
  error TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  started_at TEXT,
  fetched_at TEXT
);
CREATE INDEX site_audits_lead ON site_audits(lead_id, created_at);
CREATE INDEX site_audits_status ON site_audits(status, id);
CREATE INDEX site_audits_batch ON site_audits(batch);
