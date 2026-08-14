FROM onlyoffice/documentserver:latest

# Persistent data, logs and the PostgreSQL/RabbitMQ services used by the image
# must be mounted by the platform. JWT is enabled through runtime variables;
# secrets are never baked into this image.
HEALTHCHECK --interval=30s --timeout=10s --start-period=90s --retries=5 \
  CMD curl --fail http://127.0.0.1/healthcheck || exit 1
