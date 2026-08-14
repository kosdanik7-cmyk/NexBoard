# Archived Base44 deployment path

The former Base44-hosted authentication, functions, Stripe webhook, and domain
instructions were retired during the independent-platform cutover. They must
not be used for new staging or production deployments.

The `base44/` directory is retained only as migration evidence and is excluded
from release archives. Production code does not import the Base44 SDK, the
Vite plugin, or any Base44 network fallback. Use `docs/deployment/setup.md` and
`docs/deployment/stripe-domain-google.md` for the current system.
