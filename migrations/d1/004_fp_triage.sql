-- Automated Workers AI false-positive triage columns on versions
alter table versions add column triage_label text check (triage_label is null or triage_label in ('likely_false_positive', 'needs_review', 'confirmed_risk'));
alter table versions add column triage_reason text;
alter table versions add column triage_model text;
alter table versions add column triaged_at text;
