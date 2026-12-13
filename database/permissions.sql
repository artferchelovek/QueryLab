\getenv reader_password QUERYLAB_DB_PASSWORD
CREATE ROLE querylab LOGIN PASSWORD :'reader_password' CONNECTION LIMIT 12;
SELECT format('REVOKE ALL ON DATABASE %I FROM PUBLIC', current_database()) \gexec
SELECT format('GRANT CONNECT ON DATABASE %I TO querylab', current_database()) \gexec
REVOKE ALL ON SCHEMA public, medical FROM PUBLIC;
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA medical FROM PUBLIC;
GRANT USAGE ON SCHEMA medical TO querylab;
GRANT SELECT ON ALL TABLES IN SCHEMA medical TO querylab;
ALTER ROLE querylab SET default_transaction_read_only = on;
ALTER ROLE querylab SET search_path = pg_catalog, medical, pg_temp;
ALTER ROLE querylab SET statement_timeout = '3s';
ALTER ROLE querylab SET idle_in_transaction_session_timeout = '5s';
ALTER ROLE querylab SET work_mem = '4MB';
ALTER ROLE querylab SET temp_file_limit = '32MB';
