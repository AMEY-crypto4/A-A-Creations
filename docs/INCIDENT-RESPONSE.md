# Incident response plan

Version 1.0, 2026-12-04. Owner: Amey Parab (A&A Creations). Review every 6 months and after every
incident. Engineering and process document, not legal advice: confirm the reporting duties with a
lawyer before you rely on them.

Sources: `docs/research/DPDP-RULES.md` §B5 and §B14 (DPDP Act 2023 s.8(6), DPDP Rules 2025 Rule 7,
CERT-In Directions of 28 April 2022). Most DPDP duties start on **13 May 2027**. CERT-In reporting
applies **today**.

## 1. What counts as an incident

- **Personal data breach**: any unauthorised processing, or accidental disclosure, acquisition,
  sharing, use, alteration, destruction or loss of access to personal data. There is **no size
  threshold**: one lead's phone number sent to the wrong person is a breach.
- **Security incident**: a compromised account (Gmail, GitHub, Netlify, domain registrar), a stolen
  or lost laptop or phone, malware, a defaced site, leaked keys, a client site taken over.

Examples for A&A: Studio laptop stolen; Gmail password phished; `.env` pushed to the public GitHub
repo; a Studio backup file shared by mistake; a client's site serving malicious code; an enquiry
CSV attached to the wrong WhatsApp chat.

## 2. The clocks

| Clock | Starts | Deadline | In force |
|---|---|---|---|
| CERT-In report | When you notice a listed incident (data breach, data leak, unauthorised access, website defacement, malicious code, etc.) | **6 hours** | Today |
| Affected people (DPDP Rule 7(1)) | When you become aware | **Without delay** | From 13 May 2027 |
| Data Protection Board, first report (Rule 7(2)(a)) | When you become aware | **Without delay** | From 13 May 2027 |
| Data Protection Board, detailed report (Rule 7(2)(b)) | When you become aware | **72 hours** (or longer if the Board agrees in writing) | From 13 May 2027 |
| A&A as processor → client | When A&A becomes aware of a breach on a client's site or data | **24 hours** (set in A&A's DPA so the client can meet "without delay") | Contract |

CERT-In contact (check before use): incident@cert-in.org.in, phone 1800-11-4949, fax 1800-11-6969.
The Board's reporting channel is not yet published (2026-12-04); check dpbi.gov.in.

## 3. Steps

1. **Detect and record (minute 0).** Open Studio → Compliance → Breach log (or this file's log
   table if Studio is unavailable). Record `detected_at` and `aware_at` (the clocks start here),
   who noticed, what systems, what data, how many people.
2. **Contain (first hour).**
   - Account takeover: change the password from a clean device, sign out all sessions, re-enrol
     MFA, check recovery email/phone, check forwarding rules and connected apps.
   - Leaked secret: revoke/rotate the key at the provider first, then remove it from git history
     (rewrite + force-push only after rotation), then check provider logs for use.
   - Lost/stolen laptop: BitLocker protects the disk. Sign out Google/GitHub/Netlify sessions from
     another device; reset Studio auth on the replacement machine (`apps/studio/server/reset-auth.ts`)
     and restore from the latest off-site backup.
   - Site compromise: roll back to the last good Netlify deploy, rotate deploy keys, check for
     injected scripts.
3. **Assess (first 4 hours).** What personal data (names, phones, emails, invoices)? Whose? Is it
   recoverable or already public? Could it cause harm (fraud, harassment, financial loss)?
4. **Report.**
   - CERT-In within 6 hours for listed incidents (template C below).
   - From 13 May 2027: affected people without delay (template A) and the Board without delay +
     detailed report within 72 hours (template B).
   - If the data belongs to a client's site or visitors (A&A is processor): notify the client
     within 24 hours (template D). The client then notifies people and the Board.
5. **Recover.** Restore from backups (Studio: `studio-data/backups/`; site: Netlify deploy history),
   confirm the fix, monitor for 14 days.
6. **Learn (within 7 days).** Write what happened, root cause, what changes, and update
   `docs/security/RISK-REGISTER.md`. Close the record in the breach log.
7. **Keep evidence.** Keep screenshots, provider log exports and emails for at least 180 days
   (CERT-In) and as long as any claim is possible.

## 4. Templates

### A. To an affected person (WhatsApp/email; plain language)

> Subject: Important: an incident affecting your information with A&A Creations
>
> Hello {{name}},
>
> On {{date}} we found that {{what happened, in one sentence}}. The information involved was
> {{e.g. your name and phone number}}. {{It was / was not}} {{further detail on extent and timing}}.
>
> What this could mean for you: {{likely consequences, e.g. you may receive unexpected calls or
> messages}}.
>
> What we have done: {{containment and fixes}}.
>
> What you can do: {{e.g. ignore messages claiming to be from us that ask for payment; we will never
> ask for OTPs or bank details}}.
>
> Questions: {{grievance officer name}}, {{email}}, {{phone}}. We are sorry this happened.
> A&A Creations

### B. Detailed report to the Data Protection Board (within 72 hours; Rule 7(2)(b))

1. Updated description of the breach (nature, extent, timing, location).
2. Broad facts on the events, circumstances and reasons.
3. Measures taken or proposed to mitigate risk.
4. Findings on who caused it, if known.
5. Remedial steps to prevent a repeat.
6. Report on the notices sent to affected people (how many, when, how).
Business contact: {{name, role, email, phone}}.

### C. CERT-In incident report (within 6 hours)

Email to incident@cert-in.org.in. Use CERT-In's current incident reporting form if published on
cert-in.org.in. Include: reporter name and contact, organisation (A&A Creations, sole
proprietorship, Mumbai), incident type, date/time noticed, systems affected (with IPs/URLs),
description, actions taken, whether personal data is involved.

### D. A&A (processor) to a client (within 24 hours)

> Subject: Security incident affecting {{client site / data}}: action needed
>
> Hello {{client contact}}, on {{date/time}} we became aware that {{what happened}} affecting
> {{site/system}}. Data involved: {{categories, number of people}}. We have {{containment}}. As the
> Data Fiduciary for your visitors' data you may need to notify the affected people and, from
> 13 May 2027, the Data Protection Board. We attach the details you need for those notices and will
> support you. Contact: Amey, {{phone}}, {{email}}.

## 5. Breach log (fallback when Studio is unavailable)

| ID | Detected | Aware | What | Data / people | CERT-In sent | People notified | Board first / 72h | Client notified | Closed | Lessons |
|---|---|---|---|---|---|---|---|---|---|---|
| | | | | | | | | | | |
