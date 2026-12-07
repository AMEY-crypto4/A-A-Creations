-- Outreach: lead priority, tags, finder reference and website score (filled by wave-2 tools), contact
-- tracking (first/last contact, count), WhatsApp opt-in date (the playbook requires it) and do-not-contact.
-- Clients get the same contact tracking and a follow-up date. Contact log entries live on the timeline
-- (activities) with a channel and an outcome.

ALTER TABLE leads ADD COLUMN priority TEXT NOT NULL DEFAULT 'warm' CHECK (priority IN ('hot', 'warm', 'cold'));
ALTER TABLE leads ADD COLUMN tags TEXT NOT NULL DEFAULT '';
-- e.g. "google:ChIJ..." (Google place_id) or "osm:node/123" (OpenStreetMap); wave-2 finders fill it.
ALTER TABLE leads ADD COLUMN source_ref TEXT NOT NULL DEFAULT '';
ALTER TABLE leads ADD COLUMN website_score INTEGER CHECK (website_score IS NULL OR (website_score BETWEEN 0 AND 100));
ALTER TABLE leads ADD COLUMN first_contacted_on TEXT;
ALTER TABLE leads ADD COLUMN last_contacted_at TEXT;
ALTER TABLE leads ADD COLUMN contact_count INTEGER NOT NULL DEFAULT 0 CHECK (contact_count >= 0);
ALTER TABLE leads ADD COLUMN whatsapp_opt_in_at TEXT;
ALTER TABLE leads ADD COLUMN do_not_contact INTEGER NOT NULL DEFAULT 0 CHECK (do_not_contact IN (0, 1));
ALTER TABLE leads ADD COLUMN lost_reason TEXT NOT NULL DEFAULT '';

ALTER TABLE clients ADD COLUMN follow_up_date TEXT;
ALTER TABLE clients ADD COLUMN first_contacted_on TEXT;
ALTER TABLE clients ADD COLUMN last_contacted_at TEXT;
ALTER TABLE clients ADD COLUMN contact_count INTEGER NOT NULL DEFAULT 0 CHECK (contact_count >= 0);
ALTER TABLE clients ADD COLUMN whatsapp_opt_in_at TEXT;
ALTER TABLE clients ADD COLUMN do_not_contact INTEGER NOT NULL DEFAULT 0 CHECK (do_not_contact IN (0, 1));

ALTER TABLE activities ADD COLUMN channel TEXT;
ALTER TABLE activities ADD COLUMN outcome TEXT;

-- Follow-up and status queries (Today view, Leads filters, calendar export). leads(status),
-- leads(follow_up_date) and clients(stage) already exist from 002.
CREATE INDEX leads_status_follow_up ON leads(status, follow_up_date);
CREATE INDEX leads_priority_status ON leads(priority, status);
CREATE INDEX leads_not_contacted ON leads(status, contact_count);
CREATE INDEX clients_follow_up ON clients(follow_up_date);
CREATE INDEX activities_kind ON activities(kind);
