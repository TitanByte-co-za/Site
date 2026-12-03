# Automation activation

1. Start the existing Node gateway with REVENUE_MODE=sandbox, a new isolated DATA_DIR and an explicitly provisioned local operator named in REVENUE_ADMIN_USERS. Use only @example.test synthetic contacts.
2. Open /contact/#quick-enquiry for a test enquiry and /admin/revenue/ after signing in as the operator. API endpoints under /api/revenue/admin/ support event entry, timeline, preferences, individual controls and retry recovery.
3. Review queued and completed jobs and audit activity. Confirm turning on the emergency stop prevents execution. Consent withdrawal cancels future promotional jobs. All channels are simulated.
4. For production, approve data processing, ownership, incident and suppression procedures. Select each provider, implement independently verified adapters, and test real statuses in the provider's sandbox. Review the deployment and legal prerequisites before enabling channels. Current REVENUE_MODE=production is locked.
5. For rollback, set the emergency stop, disable initiation and investigate pending jobs. Preserve audit records and avoid resending jobs until the provider outcome is reconciled.
