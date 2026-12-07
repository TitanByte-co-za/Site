FROM node:24-bookworm
WORKDIR /app/invoice-studio
COPY invoice-studio/package*.json ./
ENV PLAYWRIGHT_BROWSERS_PATH=/opt/chromium
RUN npm ci --ignore-scripts && npx playwright install --with-deps chromium && chmod -R a+rX /opt/chromium
COPY invoice-studio/*.mjs ./
COPY invoice-studio/migrations ./migrations
COPY invoice-studio/public ./public
COPY invoice-studio/meet ./meet
COPY invoice-studio/signature ./signature
RUN npm run build:meet && npm prune --omit=dev --ignore-scripts
COPY site /app/site
RUN chmod -R a+rX /app && install -d -m 0700 -o node -g node /data
USER node
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8080 DATA_DIR=/data
VOLUME /data
EXPOSE 8080
CMD ["node","server.mjs"]
