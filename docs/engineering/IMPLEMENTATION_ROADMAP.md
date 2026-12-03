# Implementation Roadmap

This plan is ordered by dependency and risk; dates require founder approval.

1. **Engineering baseline:** CI (implemented locally on feature branch); confirm CI execution after an approved PR; Ubuntu 24.04/WSL full-suite verification now passes; CI now includes a production Docker image build, pending its first pull-request run; retain local dependency/security evidence and add release evidence.
2. **Management and deployment facts:** verify legal/company particulars, deployed source/host, data location, owner roles, DNS/mail configuration without changes, support and recovery targets.
3. **Foundation for company operations:** agree data controller/processor roles, retention/deletion, admin bootstrap/MFA, notification provider and internal-vs-tenant data boundary.
4. **Enquiries vertical slice:** validated server intake, abuse controls, durable storage, staff queue, status/assignment/audit, reversible archive, notification outbox and retention only after approved data/consent policy.
5. **Quotes/customers/admin:** enquiry conversion, editable prospect profiles, linked quote summaries, an audited activity timeline and expiring project metadata implemented locally; versioned quote drafts, checked calculations, optional fixed draft discounts, a paginated read-only version history and an audited internal-only review PDF implemented locally. Next: approve currency/numbering/VAT/discount authority/terms, add controlled approval and customer delivery/acceptance history, and complete CRM document/communication relationships after the private-storage and customer-contact prerequisites in [BLOCKERS.md](BLOCKERS.md) are resolved. No pricing/tax/contract facts until management confirms.
6. **Production architecture:** select host and database from availability, cost, region, operational capacity and scale; use the preliminary [hosting evaluation](HOSTING_EVALUATION.md) as a starting point. Then implement staging, CI/CD, secrets, monitoring, backups and a restore drill.
7. **Product platform:** confirm each tool's deployed/commercial lifecycle; stabilize and support before product expansion.

Do not split services or replace the stack without measurements and an approved architecture decision. No deployment, DNS, email, purchase or production data change is authorized by this roadmap.
