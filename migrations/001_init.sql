CREATE TABLE applicants (id SERIAL PRIMARY KEY, first_name TEXT NOT NULL, last_name TEXT NOT NULL, national_id TEXT NOT NULL UNIQUE, phone_number TEXT NOT NULL, submitted_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE administrators (id SERIAL PRIMARY KEY, username TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'admin', is_active BOOLEAN NOT NULL DEFAULT true, must_change_password BOOLEAN NOT NULL DEFAULT true, created_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE audit_logs (id SERIAL PRIMARY KEY, administrator_id INT REFERENCES administrators(id) ON DELETE SET NULL, action TEXT NOT NULL, description TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE sessions (token_hash TEXT PRIMARY KEY, administrator_id INT NOT NULL REFERENCES administrators(id) ON DELETE CASCADE, expires_at TIMESTAMPTZ NOT NULL);
CREATE TABLE attempts (id SERIAL PRIMARY KEY, k TEXT NOT NULL, at TIMESTAMPTZ NOT NULL DEFAULT now());
INSERT INTO administrators (username, password_hash, role) VALUES ('admin', '1a187e0d8dcff928c44bc7d2ea0769fb:8602c45c1da1565a3c3e2fa70d0f13dfbbad875c76169c59ed3d13422973a4f6', 'main');
