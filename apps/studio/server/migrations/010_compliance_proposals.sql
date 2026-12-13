-- 010: Compliance centre (consent events, rights-request workflow, breach log, retention runs, ISMS reviews)
-- and Proposals & agreements. Log-style tables hold ids, counts and dates only, never personal data.

-- Consent withdrawals and do-not-contact recorded by hand in the Compliance centre (CR-11). Append-only.
-- The person is referenced by record id plus the SHA-256 of the lowercased email (or phone digits), like
-- consent_records, so the event outlives an erased lead or client (RT-CON).
CREATE TABLE consent_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL,
  event TEXT NOT NULL CHECK (event IN ('marketing_withdrawn', 'do_not_contact')),
  channel TEXT NOT NULL CHECK (channel IN ('website', 'email', 'whatsapp', 'phone', 'in_person', 'other')),
  subject_type TEXT NOT NULL CHECK (subject_type IN ('lead', 'client')),
  subject_id INTEGER NOT NULL,
  subject_hash TEXT NOT NULL DEFAULT '',
  dsr_id INTEGER,
  recorded_at TEXT NOT NULL
);
CREATE INDEX consent_events_subject ON consent_events(subject_type, subject_id);

CREATE TRIGGER consent_events_no_update BEFORE UPDATE ON consent_events
BEGIN
  SELECT RAISE(ABORT, 'consent_events is append-only');
END;

-- Rights requests (006): how they arrived, the identity check, and when the requester's details were
-- scrubbed (RT-DSR: plain details until closure + 12 months, then a skeleton until closure + 3 years).
ALTER TABLE dsr_requests ADD COLUMN channel TEXT NOT NULL DEFAULT 'web' CHECK (channel IN ('web', 'email', 'whatsapp', 'phone', 'in_person', 'post', 'other'));
ALTER TABLE dsr_requests ADD COLUMN verified_at TEXT;
ALTER TABLE dsr_requests ADD COLUMN verification_method TEXT NOT NULL DEFAULT '';
ALTER TABLE dsr_requests ADD COLUMN scrubbed_at TEXT;

-- What was done for each request (DSR-10). Summaries carry counts and record ids, never personal data.
CREATE TABLE dsr_actions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  dsr_id INTEGER NOT NULL REFERENCES dsr_requests(id) ON DELETE CASCADE,
  at TEXT NOT NULL,
  action TEXT NOT NULL,
  summary TEXT NOT NULL,
  actor_id INTEGER
);
CREATE INDEX dsr_actions_dsr ON dsr_actions(dsr_id);

CREATE TRIGGER dsr_actions_no_update BEFORE UPDATE ON dsr_actions
BEGIN
  SELECT RAISE(ABORT, 'dsr_actions is append-only');
END;

-- Breach log (DATA-MAP 3i). Clocks start at aware_at. Affected people are a count, never a list.
CREATE TABLE breaches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  detected_at TEXT NOT NULL,
  aware_at TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'fiduciary' CHECK (role IN ('fiduciary', 'processor')),
  client_id INTEGER REFERENCES clients(id) ON DELETE SET NULL,
  -- JSON arrays of ids from shared/compliance.ts (BREACH_DATA, BREACH_SYSTEMS).
  data_categories TEXT NOT NULL DEFAULT '[]',
  systems TEXT NOT NULL DEFAULT '[]',
  people_affected INTEGER NOT NULL DEFAULT 0 CHECK (people_affected >= 0),
  cert_in_applies INTEGER NOT NULL DEFAULT 1 CHECK (cert_in_applies IN (0, 1)),
  cert_in_sent_at TEXT,
  board_initial_sent_at TEXT,
  board_detailed_sent_at TEXT,
  extension_requested_at TEXT,
  principals_notified_at TEXT,
  client_notified_at TEXT,
  cause TEXT NOT NULL DEFAULT '',
  mitigation TEXT NOT NULL DEFAULT '',
  remediation TEXT NOT NULL DEFAULT '',
  lessons TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  closed_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX breaches_status ON breaches(status, aware_at);

-- Retention dry runs and purges: counts per rule only (JSON of numbers).
CREATE TABLE retention_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('dry_run', 'purge')),
  counts TEXT NOT NULL,
  total INTEGER NOT NULL DEFAULT 0,
  actor_id INTEGER
);

CREATE TRIGGER retention_runs_no_update BEFORE UPDATE ON retention_runs
BEGIN
  SELECT RAISE(ABORT, 'retention_runs is append-only');
END;

-- ISMS quarterly self-reviews (docs/security/ISMS.md §8). items: JSON array of checklist item ids ticked.
CREATE TABLE reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL DEFAULT 'isms_quarterly' CHECK (kind IN ('isms_quarterly')),
  done_on TEXT NOT NULL,
  items TEXT NOT NULL DEFAULT '[]',
  restore_tested_on TEXT,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX reviews_done ON reviews(kind, done_on);

-- ------------------------------------------------------------------------------------------- proposals

INSERT INTO counters (name, value) VALUES ('proposal', 0), ('agreement', 0);

CREATE TABLE proposals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  number TEXT NOT NULL UNIQUE,
  client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  quote_id INTEGER REFERENCES quotes(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'sent', 'accepted', 'declined')),
  current_version INTEGER NOT NULL DEFAULT 1,
  sent_at TEXT,
  accepted_on TEXT,
  accepted_version INTEGER,
  accepted_at TEXT,
  declined_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX proposals_client ON proposals(client_id);
CREATE INDEX proposals_quote ON proposals(quote_id);

-- One row per version. content is JSON (shared/proposals.ts ProposalContent) with the price copied from
-- the quote when the version was saved. A version that was sent is never edited: changes make a new one.
CREATE TABLE proposal_versions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  proposal_id INTEGER NOT NULL REFERENCES proposals(id) ON DELETE CASCADE,
  version INTEGER NOT NULL,
  content TEXT NOT NULL,
  sent_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (proposal_id, version)
);

CREATE TRIGGER proposal_versions_sent_locked BEFORE UPDATE OF content ON proposal_versions
WHEN OLD.sent_at IS NOT NULL
BEGIN
  SELECT RAISE(ABORT, 'a sent proposal version cannot be changed');
END;

-- Service agreement for a proposal. terms: JSON (AgreementTerms). Once accepted, accepted_snapshot holds
-- the full text (AgreementDoc JSON) with its SHA-256, and the row can no longer change or be deleted.
CREATE TABLE agreements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  number TEXT NOT NULL UNIQUE,
  proposal_id INTEGER NOT NULL UNIQUE REFERENCES proposals(id) ON DELETE CASCADE,
  client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'sent', 'accepted')),
  terms TEXT NOT NULL,
  sent_at TEXT,
  accepted_at TEXT,
  accepted_on TEXT,
  accepted_name TEXT,
  accepted_method TEXT,
  accepted_snapshot TEXT,
  snapshot_sha256 TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX agreements_client ON agreements(client_id);

CREATE TRIGGER agreements_accepted_locked BEFORE UPDATE ON agreements
WHEN OLD.accepted_snapshot IS NOT NULL
BEGIN
  SELECT RAISE(ABORT, 'an accepted agreement cannot be changed');
END;

CREATE TRIGGER agreements_accepted_no_delete BEFORE DELETE ON agreements
WHEN OLD.accepted_snapshot IS NOT NULL
BEGIN
  SELECT RAISE(ABORT, 'an accepted agreement cannot be deleted');
END;
