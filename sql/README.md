# Database setup

For a fresh database, run `schema.sql` once. It creates the complete current
schema; the dated files in `migrations/` are only for upgrading older installs
and must not be run on top of a fresh schema.

For an existing database created from an earlier version of this schema, run
`migrations/20261230_client_owned_task_timestamps.sql` once after deploying the
matching application. Task event times are supplied by the user's device and
stored in UTC; the application sync connection also uses UTC.

Task data lives in `user_tasks` and `company_tasks`. Assignment status history,
personal status history, and company messages are stored in their respective
child tables and are removed automatically with their parent task/assignment.
