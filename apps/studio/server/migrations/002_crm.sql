-- 002: Clients (with pipeline stage), leads, the shared activity timeline and consent records.

CREATE TABLE clients (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_name TEXT NOT NULL,
  contact_name TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  -- State name from the GST list; decides CGST+SGST (same state as A&A) or IGST.
  state TEXT NOT NULL DEFAULT '',
  industry TEXT NOT NULL DEFAULT '',
  gstin TEXT NOT NULL DEFAULT '',
  website TEXT NOT NULL DEFAULT '',
  instagram TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  stage TEXT NOT NULL DEFAULT 'lead' CHECK (stage IN ('lead', 'audit_sent', 'quoted', 'deposit_paid', 'in_progress', 'review', 'delivered', 'fully_paid', 'lost')),
  stage_changed_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX clients_stage ON clients(stage);

CREATE TABLE leads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_name TEXT NOT NULL,
  contact_name TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  industry TEXT NOT NULL DEFAULT '',
  website TEXT NOT NULL DEFAULT '',
  instagram TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT 'other' CHECK (source IN ('walk_in', 'referral', 'instagram', 'google_maps', 'website_form', 'cold_call', 'whatsapp', 'other')),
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
  updated_at TEXT NOT NULL
);
CREATE INDEX leads_status ON leads(status);
CREATE INDEX leads_follow_up ON leads(follow_up_date);

-- One timeline for leads and clients (projects join in 004). Summaries are short and factual:
-- message bodies stay in WhatsApp or email, never copied in.
CREATE TABLE activities (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL,
  lead_id INTEGER REFERENCES leads(id) ON DELETE CASCADE,
  client_id INTEGER REFERENCES clients(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  summary TEXT NOT NULL,
  ref_type TEXT,
  ref_id INTEGER
);
CREATE INDEX activities_lead ON activities(lead_id);
CREATE INDEX activities_client ON activities(client_id);
CREATE INDEX activities_at ON activities(at);

-- Consent evidence from the website form (one row per purpose, never bundled). The person is identified
-- only by a SHA-256 hash of the lowercased email (or digits-only phone). Insert-only: no UPDATE.
-- lead_id has no foreign key on purpose: the record outlives the lead (retention RT-CON).
-- The wave-2 compliance centre displays this table.
CREATE TABLE consent_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  given_at TEXT NOT NULL,
  notice_version TEXT NOT NULL,
  purpose TEXT NOT NULL CHECK (purpose IN ('service_enquiry', 'marketing')),
  channel TEXT NOT NULL DEFAULT 'website',
  subject_hash TEXT NOT NULL,
  subject_kind TEXT NOT NULL CHECK (subject_kind IN ('email', 'phone')),
  form_name TEXT NOT NULL DEFAULT '',
  source_page TEXT NOT NULL DEFAULT '',
  lead_id INTEGER,
  imported_at TEXT NOT NULL
);
CREATE UNIQUE INDEX consent_records_unique ON consent_records(subject_hash, purpose, given_at);
CREATE INDEX consent_records_lead ON consent_records(lead_id);

CREATE TRIGGER consent_records_no_update BEFORE UPDATE ON consent_records
BEGIN
  SELECT RAISE(ABORT, 'consent_records is insert-only');
END;
