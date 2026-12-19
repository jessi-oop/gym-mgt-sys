-- Sample data only (public repo): made-up people, @example.com emails.
-- Safe to re-run: existing rows are left alone.
--
-- Sample PINs (pin_hash = hex(SHA-256(pin_salt || pin)), salt as the hex string, UTF-8):
--   Maria Santos (staff)  PIN 1234
--   Paolo Reyes  (staff)  PIN 5678
-- The owner has no PIN set; the front-desk account can never have one.

INSERT OR IGNORE INTO staff (id, name, email, kind, pin_hash, pin_salt) VALUES
  (1, 'Owen Owner', 'owner@example.com', 'owner', NULL, NULL),
  (2, 'Maria Santos', 'maria@example.com', 'staff',
    'd44b65568ab648f0a337326a7bcb7e66dab0cc26326f7229cc766d3082f3f2e8', 'c318c4dd6fc1ce1e8b1e08b223241586'),
  (3, 'Paolo Reyes', 'paolo@example.com', 'staff',
    'ca43e931ab65d80436f46febad872b498ad9f1512026bb10415f4ba89b116bdd', '90ab4497642060a04a5d48b5432da62a'),
  (4, 'Front Desk', 'frontdesk@example.com', 'front_desk', NULL, NULL);

INSERT OR IGNORE INTO settings (key, value) VALUES ('gym_name', 'IronGym');
