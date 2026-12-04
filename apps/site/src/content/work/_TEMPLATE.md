---
# HOW TO ADD A CASE STUDY (only for a real client who agreed in writing)
# 1. Copy this file in the same folder, e.g. "sharma-jewellers.md" -> /work/sharma-jewellers/
#    (files starting with "_" are never published).
# 2. Keep the client's written permission (email or WhatsApp message) with the project records.
#    The build refuses a case study unless `permission: true` is set.
# 3. Results: list only what was actually measured, and say how (e.g. "Google Business Profile
#    insights, Jan vs Mar 2027"). Leave `results: []` if nothing was measured. Never estimate.
# 4. Optional cover image: put it next to this file (e.g. sharma-jewellers-cover.jpg) and set
#    `cover: ./sharma-jewellers-cover.jpg` plus `coverAlt`. Astro optimises it at build time.
# 5. Remove `draft: true` (or set it to false) when the client has approved the text.
#
title: How Example Jewellers moved their designs from Instagram to a catalogue site
client: Example Jewellers
industry: jewellers            # one of the ids in content/industries.json
summary: One or two sentences (50 to 170 characters) about what changed for the business.
problem: What was wrong before, in the client's words where possible.
built:
  - Catalogue website with categories and design codes
  - WhatsApp enquiry basket
results: []
#  - label: Enquiries received on WhatsApp in the first month
#    value: "42"
#    measuredHow: Count of WhatsApp messages that started from the website, 1-31 Jan 2027
# url: https://www.example.com  # optional link to the live site
# cover: ./example-cover.jpg
# coverAlt: Home page of the Example Jewellers website on a phone
publishedAt: 2026-12-04
permission: true
draft: true
---

Tell the story in three short parts: what the business needed, what we built and why, and what the
owner says now (only words they have approved).
