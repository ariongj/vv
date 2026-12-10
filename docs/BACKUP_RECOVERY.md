# Backup and recovery

## Required production policy

- Encrypted D1/database backups with documented frequency, retention and geographically appropriate storage.
- Versioning and retention for approved R2/file objects, including receipts and legal holds.
- Separation of backup encryption keys from backup data.
- Restore credentials restricted to designated operators with MFA and audit logging.
- Recovery-point and recovery-time objectives approved by the organization.

## Recovery test

1. Declare a controlled exercise and record owners and scope.
2. Restore the latest approved backup into an isolated environment.
3. Verify schema/migration integrity, membership histories, consent versions, financial totals, audit continuity and object references.
4. Confirm no production communication or payment adapters are active in the exercise.
5. Run representative application, portal, review, finance and privacy workflows.
6. Record actual recovery point/time, discrepancies and corrective owners.
7. Securely remove the isolated environment under the retention policy.

No production launch is approved until a restore test has succeeded and its evidence has been reviewed.
