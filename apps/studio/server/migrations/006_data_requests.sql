-- Data requests from the website's data-request form (DPDP / SPDI rights: access, correction, erasure,
-- withdraw consent, nominate, grievance). Imported from the Netlify Forms export; they never become leads.
-- Wave 2's compliance centre works through them (status, resolution). Re-importing the same submission
-- adds nothing (unique subject + type + received time).

CREATE TABLE dsr_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  request_type TEXT NOT NULL CHECK (request_type IN ('access', 'correction', 'erasure', 'withdraw-consent', 'nominate', 'grievance')),
  -- When the person sent it (the form's submitted_at), else the import time.
  received_at TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL DEFAULT '',
  form_name TEXT NOT NULL DEFAULT '',
  source_page TEXT NOT NULL DEFAULT '',
  notice_version TEXT NOT NULL DEFAULT '',
  -- sha256 of the email (or phone digits, or name + message) for idempotent imports.
  subject_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'done', 'rejected')),
  matched_leads INTEGER NOT NULL DEFAULT 0,
  matched_clients INTEGER NOT NULL DEFAULT 0,
  resolution TEXT NOT NULL DEFAULT '',
  resolved_at TEXT,
  imported_at TEXT NOT NULL
);
CREATE UNIQUE INDEX dsr_requests_unique ON dsr_requests(subject_hash, request_type, received_at);
CREATE INDEX dsr_requests_status ON dsr_requests(status, received_at);

-- Marketing consent withdrawal (from a withdraw-consent request, or by hand later). Leads already have
-- consent_marketing (from the website form); clients get it here.
ALTER TABLE leads ADD COLUMN marketing_withdrawn_at TEXT;
ALTER TABLE clients ADD COLUMN consent_marketing INTEGER CHECK (consent_marketing IS NULL OR consent_marketing IN (0, 1));
ALTER TABLE clients ADD COLUMN marketing_withdrawn_at TEXT;
