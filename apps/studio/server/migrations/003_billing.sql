-- 003: Document counters, quotes, invoices and payments. All money is integer paise.

-- Atomic numbering: UPDATE ... SET value = value + 1 RETURNING value inside the same transaction as the
-- insert. Numbers are never reused (a deleted draft quote leaves its number unused).
CREATE TABLE counters (
  name TEXT PRIMARY KEY,
  value INTEGER NOT NULL DEFAULT 0
);
INSERT INTO counters (name, value) VALUES ('quote', 0), ('invoice', 0);

CREATE TABLE quotes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  number TEXT NOT NULL UNIQUE,
  client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'sent', 'accepted', 'declined', 'expired')),
  title TEXT NOT NULL DEFAULT '',
  issue_date TEXT NOT NULL,
  valid_until TEXT NOT NULL,
  discount_percent REAL NOT NULL DEFAULT 0 CHECK (discount_percent >= 0 AND discount_percent <= 100),
  tax_mode TEXT NOT NULL CHECK (tax_mode IN ('none', 'cgst_sgst', 'igst')),
  tax_rate REAL NOT NULL DEFAULT 18,
  subtotal INTEGER NOT NULL DEFAULT 0,
  discount INTEGER NOT NULL DEFAULT 0,
  taxable INTEGER NOT NULL DEFAULT 0,
  cgst INTEGER NOT NULL DEFAULT 0,
  sgst INTEGER NOT NULL DEFAULT 0,
  igst INTEGER NOT NULL DEFAULT 0,
  tax INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',
  accepted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX quotes_client ON quotes(client_id);

CREATE TABLE quote_lines (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  quote_id INTEGER NOT NULL REFERENCES quotes(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  description TEXT NOT NULL,
  sac TEXT NOT NULL DEFAULT '',
  qty REAL NOT NULL,
  unit_paise INTEGER NOT NULL,
  -- Price-list item this line came from (package or add-on id) and its estimated hours per unit.
  -- Internal only (margin panel); never printed.
  source_id TEXT NOT NULL DEFAULT '',
  est_hours REAL NOT NULL DEFAULT 0
);
CREATE INDEX quote_lines_quote ON quote_lines(quote_id);

CREATE TABLE invoices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  -- Assigned when the invoice is issued, so issued numbers are consecutive with no gaps.
  number TEXT UNIQUE,
  kind TEXT NOT NULL DEFAULT 'standard' CHECK (kind IN ('standard', 'deposit', 'balance')),
  client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE RESTRICT,
  quote_id INTEGER REFERENCES quotes(id) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'issued', 'part_paid', 'paid', 'void')),
  issue_date TEXT,
  due_date TEXT,
  discount_percent REAL NOT NULL DEFAULT 0 CHECK (discount_percent >= 0 AND discount_percent <= 100),
  tax_mode TEXT NOT NULL CHECK (tax_mode IN ('none', 'cgst_sgst', 'igst')),
  tax_rate REAL NOT NULL DEFAULT 18,
  subtotal INTEGER NOT NULL DEFAULT 0,
  discount INTEGER NOT NULL DEFAULT 0,
  taxable INTEGER NOT NULL DEFAULT 0,
  cgst INTEGER NOT NULL DEFAULT 0,
  sgst INTEGER NOT NULL DEFAULT 0,
  igst INTEGER NOT NULL DEFAULT 0,
  tax INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL DEFAULT 0,
  amount_paid INTEGER NOT NULL DEFAULT 0 CHECK (amount_paid >= 0),
  notes TEXT NOT NULL DEFAULT '',
  -- JSON snapshots taken at issue time, so later edits to the client or profile never change an issued invoice.
  bill_to TEXT,
  seller TEXT,
  void_reason TEXT,
  voided_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (amount_paid <= total)
);
CREATE INDEX invoices_client ON invoices(client_id);
CREATE INDEX invoices_quote ON invoices(quote_id);
CREATE INDEX invoices_status ON invoices(status);

CREATE TABLE invoice_lines (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  invoice_id INTEGER NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  description TEXT NOT NULL,
  sac TEXT NOT NULL DEFAULT '',
  qty REAL NOT NULL,
  unit_paise INTEGER NOT NULL,
  source_id TEXT NOT NULL DEFAULT '',
  est_hours REAL NOT NULL DEFAULT 0
);
CREATE INDEX invoice_lines_invoice ON invoice_lines(invoice_id);

-- Manual payment records. reference keeps at most the last 4 characters of the transaction reference
-- (DATA-MAP PY-04): never the payer's UPI ID, account number, IFSC or card details.
CREATE TABLE payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  invoice_id INTEGER NOT NULL REFERENCES invoices(id) ON DELETE RESTRICT,
  paid_on TEXT NOT NULL,
  amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
  method TEXT NOT NULL CHECK (method IN ('upi', 'bank_transfer', 'cash', 'payment_link', 'other')),
  reference TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX payments_invoice ON payments(invoice_id);

-- Issued invoices are immutable apart from payment status and voiding (enforced in code and here).
CREATE TRIGGER invoice_lines_locked_insert BEFORE INSERT ON invoice_lines
WHEN (SELECT status FROM invoices WHERE id = NEW.invoice_id) <> 'draft'
BEGIN
  SELECT RAISE(ABORT, 'invoice is issued: lines are locked');
END;

CREATE TRIGGER invoice_lines_locked_update BEFORE UPDATE ON invoice_lines
WHEN (SELECT status FROM invoices WHERE id = OLD.invoice_id) <> 'draft'
BEGIN
  SELECT RAISE(ABORT, 'invoice is issued: lines are locked');
END;

CREATE TRIGGER invoice_lines_locked_delete BEFORE DELETE ON invoice_lines
WHEN (SELECT status FROM invoices WHERE id = OLD.invoice_id) <> 'draft'
BEGIN
  SELECT RAISE(ABORT, 'invoice is issued: lines are locked');
END;

CREATE TRIGGER invoices_no_delete_issued BEFORE DELETE ON invoices
WHEN OLD.status <> 'draft'
BEGIN
  SELECT RAISE(ABORT, 'issued invoices cannot be deleted; void them instead');
END;

CREATE TRIGGER invoices_issued_totals_locked BEFORE UPDATE OF total, taxable, subtotal, discount, tax, cgst, sgst, igst, client_id, number, issue_date ON invoices
WHEN OLD.status <> 'draft'
BEGIN
  SELECT RAISE(ABORT, 'issued invoice amounts are locked');
END;
