-- E2E only, on top of scripts/seed.sql. Made-up data.
-- No foundation route lets the front-desk account write (all writes are owner-only), so the
-- "via" row a front-desk write would leave is seeded here for the activity-log spec.
INSERT INTO audit_log (actor_type, actor_id, via_id, action, entity_type, entity_id, before_json, after_json)
VALUES ('staff', 2, 4, 'staff.update', 'staff', '3', '{"name":"Paolo"}', '{"name":"Paolo Reyes"}');
