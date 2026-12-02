# Release security gates

Keep the legacy API away from real personal or commercial data. Phone lookup returns profile data, the voice client selects a seeded identity, and purchase processing lacks atomic stock allocation. The replacement API checks signed tokens against a configured HTTPS issuer and database roles. Authentication, role isolation, key rotation, abuse throttling, coordinate disclosure, backup restoration and database privileges require runtime review before any pilot. No compliance determination has been made.
## Branch remediation

Legacy routes were removed from the deployment entry point. Production status is unknown. The new farmer workflow sends bearer credentials and scopes every farm query on the server. Its test signing key is generated per fixture. Tokens stay in browser memory. Current gaps include rate limiting, production issuer verification, provider-side session revocation and accessible session renewal. Commerce remains disabled.
