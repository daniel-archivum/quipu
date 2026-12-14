# Minimal image, non-root user. Pin the base image by digest before production.
FROM node:22-alpine
ENV NODE_ENV=production HOST=0.0.0.0 PORT={{port}}
WORKDIR /app
COPY --chown=node:node package.json ./
COPY --chown=node:node src ./src
USER node
CMD ["node", "src/main.mjs"]
