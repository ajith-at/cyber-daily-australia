# Australian data breach register

Data source for the U51 breaches dashboard (u51.org/breaches). One file, `breaches.json`, plus logos in `logos/`.
Public information only. No private data about any individual. Written in Australian English.

## File format

```json
{"updated": "YYYY-MM-DD", "entries": [ ... ]}
```

`updated` is the date of the last edit. `entries` are sorted newest disclosed first (then by id).

| Field | Type | Meaning |
|---|---|---|
| id | string | Slug, `YYYY-MM-short-name`, using the disclosure month. Stable once published. |
| disclosed | YYYY-MM-DD | First public disclosure (organisation, regulator, government, or first reputable press report). |
| incident_date | YYYY-MM-DD or null | When the intrusion or exposure happened or was detected, if stated. Null if only a month or nothing is known. |
| organisation | string | Organisation as named publicly; a parenthesis names the third party or product when relevant. |
| sector | enum | Government, Health, Retail, Finance & Insurance, Education, Telecommunications, Energy & Utilities, Legal & Professional Services, Technology, Transport & Logistics, Not-for-profit, Other. Hospitality, tourism, travel, agriculture, mining and media map to Other. |
| jurisdiction | enum | Federal, NSW, VIC, QLD, WA, SA, TAS, ACT, NT or National. Use the state of the agency or of the organisation's base; National for national operators or where the base is not established. |
| people_affected | integer or null | Officially stated figure only (organisation, regulator or government). Otherwise null. |
| people_affected_claimed | integer or null | Figure claimed by a criminal or seller, reported by reputable press (for example KrimCo's 10.3 million for Woolworths). Never used for headline statistics. |
| affected_note | string | Short text explaining the figures, for example "not disclosed" or "about 14 million records; Woolworths is still assessing how many people were affected". Press estimates go here, not in people_affected. |
| data_types | string[] | For example names, contact details, dates of birth, ID documents, health, financial, credentials, employee data, student data, purchase history. Empty if not stated. |
| attack_vector | enum | Ransomware, Third-party/supply chain, Credential compromise, Social engineering, Vulnerability exploitation, Misconfiguration/exposure, Insider, Unknown. |
| threat_actor | string or null | Named actor. Add "(claimed)" where the name comes only from a leak-site listing or claim. |
| status | enum | See below. |
| summary | string | One to three neutral sentences, written in our own words. |
| operational_status | enum | disrupted (services still down), partially_restored, restored, no_operational_impact, unknown. Use unknown rather than guessing. |
| operational_note | string | Short note, for example "online shopping shut down since 8 Dec; stores open". |
| operational_as_of | YYYY-MM-DD | Date of the latest source for the operational status. |
| logo | string or null | Local path such as `logos/<id>.png` (or `.svg`), or null. |
| logo_source | string or null | URL on the organisation's own domain the logo was downloaded from. Null when logo is null. |
| sources | {title,url,date}[] | Primary source first (organisation statement, ASX announcement, regulator, government), then reputable press. date is the page's own publication date where it could be read, otherwise null. |
| confidence | High, Medium, Low | High: organisation or regulator statement checked, details consistent. Medium: reputable press or a partial statement. Low: single source, unverified detail, or a disputed claim. |
| last_updated | YYYY-MM-DD | Date this entry was last edited. |

### Status

- **confirmed**: the organisation (or a regulator or government) has confirmed that personal data was accessed.
- **investigating**: the organisation has disclosed an incident but not yet whether personal data was taken.
- **claimed**: only a criminal or leak-site claim, reported by reputable press, with no organisation confirmation (or an organisation denial). The dashboard keeps claimed entries out of the headline statistics.

A threat actor's claim can sit on a confirmed or investigating entry (for example youX, where the figure goes in `people_affected_claimed`).

## Inclusion rules

- Australian organisation, or an incident that materially affects Australians, and personal data accessed or stolen (or, for `investigating`, plausibly taken).
- Leave out: pure DDoS or outages with no data impact (for example the NAB outage of 9 December 2026); intrusions where the organisation reports no personal information was accessed (for example OpenAI agent probing of NSW and Victorian agencies and Services Australia); New Zealand-only incidents (keep a New Zealand organisation only where Australians are confirmed affected); organisations that report no breach with no claim reported by reputable press.
- Every entry needs at least one source that was fetched and read. Never invent incidents, figures or URLs. If a figure is uncertain, set `people_affected` to null and explain in `affected_note`.
- Do not copy text from the aggregators used as lead lists (cybersecurityhunter.com tracker, IronSights, Borderless, SmartCompany lists). They are leads only: check each against its own primary or press source and re-check status labels, because some are stale.
- OAIC notifiable data breach statistics are context only; they are not entries.

## Update process (daily run)

1. Find new incidents and changes since `updated`: organisation statements, ASX announcements, OAIC, state and federal government statements, ABC, iTnews, Cyber Daily, Information Age, The Record, databreaches.net.
2. For a new incident add an entry. For a known incident edit it in place by `id` (status, figures, vector, operational status, sources). Do not create a second entry for follow-ups.
3. Move status forward when facts change (claimed to investigating to confirmed). Record operational recovery in `operational_status`, `operational_note` and `operational_as_of` using the latest source.
4. Fetch each new source URL once and drop dead links. Primary source first.
5. Set `last_updated` on every entry touched and `updated` at the top level to today's date (Melbourne time).
6. Keep entries sorted newest disclosed first.
7. Validate: `python3 -m json.tool site/breaches/breaches.json > /dev/null`.

## Logos

Download only from the organisation's own domain (apple-touch-icon, a large icon, a logo-named og:image, or the logo image in the site header). Save to `logos/<id>.png` (at least 128 px; PNG at most 256 px) or `.svg`, and record the URL in `logo_source`. Do not use logo aggregators or hotlink. If a clean logo cannot be obtained (blocked site, tiny icon, partner logo, white-on-transparent artwork), set `logo` and `logo_source` to null and the page shows initials. Logos are the organisations' trademarks, used only to identify them.

## Notes on this first build (12 December 2026)

- Built from the verified U51 show notes (October to December) plus targeted searches for January to September.
- Source dates are read from the source page where possible; some are null.
- Research cache (search results, fetch checks) is in `/workspace/podcast/breaches-work/`, outside the site folder.
