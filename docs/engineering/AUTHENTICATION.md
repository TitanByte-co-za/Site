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

Existing auth uses scrypt password hashing, random tokens with stored digests, and HttpOnly/SameSite Strict cookies. This branch adds role history, role-change audit, an admin staff screen and another-account session revocation. It does not add MFA, password recovery, account lockout, session listing or staff-specific identity verification. Login limits are in-process. These controls must be addressed before operational deployment.
