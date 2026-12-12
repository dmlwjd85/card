# Build the static site and server with npm run build before packaging.
FROM node:22-alpine
WORKDIR /app
COPY --chown=node:node package.json ./
COPY --chown=node:node node_modules/ws ./node_modules/ws
COPY --chown=node:node dist ./dist
COPY --chown=node:node dist-server ./dist-server
USER node
EXPOSE 3000
CMD ["node", "dist-server/main.js"]
