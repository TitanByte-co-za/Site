# Company Staff Access

Company APIs reuse existing TitanByte account sessions. A session alone does not grant company access; a matching `company_roles` row is required. Public account registration never grants a role.

## Role boundaries implemented

| Role | Enquiry details | Customer/quote details | Queue changes |
| --- | --- | --- | --- |
| `super_admin` | All | All | Yes |
| `admin` | All | All | Yes |
| `project_manager` | All | All | Yes |
| `sales` | All | All | Yes |
| `technical` | Assigned enquiries only | No | No |
| `management_readonly` | Aggregate enquiry counts only | No | No |

Administrators can list staff accounts and revoke another account's sessions. Only a super administrator can change roles; role changes are recorded. The final super administrator cannot be removed, and a super administrator cannot demote their own account. Technical staff receive only assigned enquiry rows and notes. Read-only management receives aggregate counts without activity rows or notification details.

Technical staff can read notes only for assigned enquiries. Read-only management can access aggregate counts but not personal prospect/enquiry/quote data, activity rows or notification references. Super administrators can change roles through the staff screen/API. Local operators can also assign a role to an existing account with `npm run admin:role -- <id> <role>`.

## Session limitations

Account passwords use scrypt; session tokens are random and stored as digests, with HttpOnly/SameSite Strict cookies. Sessions expire after 30 days; login rechecks that the account remains active inside the transaction that creates the session, so a suspension during password verification cannot leave a session that becomes usable after reactivation. Expired rows are deleted by scheduled maintenance at startup and on each scheduler tick, using the migration 017 expiry index. With `STUDIO_JOB_INTERVAL_MS=0`, background maintenance is disabled; expired sessions still fail authentication and are removed on the next login. Account authentication and Meet password hashing share a process-local limit of four concurrent scrypt operations; when full, new hash work receives a retryable `503` response. The per-IP request limits remain in place and use bounded key storage with cooldown-throttled cleanup. A multi-instance deployment would need shared admission/rate controls, and the local limits have not been capacity-tested on a production host. This branch also adds role history, role-change audit, an admin staff screen, another-account session revocation, and a self-service control to revoke all of the signed-in account's current sessions. The self-service action does not change the password and does not stop a later login from creating a new session. It does not add MFA, password recovery, session listing or staff-specific identity verification.

Password recovery is intentionally not wired to the profile email: that address is optional, editable and not verified as belonging to the account holder, while the existing SMTP path is limited to staff notifications. Recovery needs a verified account-email lifecycle, approved delivery settings and decisions for existing accounts and staff/bootstrap access. Once those prerequisites are approved, use short-lived single-use reset tokens stored as digests, generic responses for known and unknown accounts, rate limits, the shared scrypt admission cap, atomic password updates and session revocation. See [management blockers](BLOCKERS.md).
