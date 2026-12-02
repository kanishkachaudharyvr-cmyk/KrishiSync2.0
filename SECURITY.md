# Release security gates

Keep the legacy API away from real personal or commercial data. Phone lookup returns profile data, the voice client selects a seeded identity, and purchase processing lacks atomic stock allocation. The replacement API checks signed tokens against a configured HTTPS issuer and database roles. Authentication, role isolation, key rotation, abuse throttling, coordinate disclosure, backup restoration and database privileges require runtime review before any pilot. No compliance determination has been made.
## Branch remediation

Legacy routes were removed from the deployment entry point. Production status is unknown. The new farmer workflow sends bearer credentials and scopes every farm query on the server. Its test signing key is generated per fixture. Tokens stay in browser memory. Current gaps include rate limiting, production issuer verification, provider-side session revocation and accessible session renewal. Commerce remains disabled.
## Phase 3

Commerce mutations require role authorization and a confirmed request bound to the actor and payload. Server-side conditional updates protect shared stock. Database or administrator access to commerce audit payloads discloses procurement details. Retention and privileged-access policy require operational review. Trace pages escape reported text and disclose only the batch ID, crop, harvest date, inspection status and reporting provenance. The study used locally generated signing keys. No live accounts were enrolled.

The bounded speech endpoint processes raw PCM in memory and limits a process to one inference at a time. Abuse throttling across workers, speech consent review and microphone testing on target phones are outstanding. A pattern scan covered Git history and eligible workspace paths for common tokens and private keys. That scan does not certify the repository free of personal or sensitive information.
