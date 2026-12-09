-- Dijalankan Postgres hanya saat volume pertama kali dibuat.
-- Database terpisah untuk unit/integration test dan e2e test, supaya test
-- tidak pernah menyentuh data development.
CREATE DATABASE khena_test OWNER khena;
