FROM node:24-bookworm
WORKDIR /app/invoice-studio
COPY invoice-studio/package*.json ./
ENV PLAYWRIGHT_BROWSERS_PATH=/opt/chromium
RUN npm ci && npx playwright install --with-deps chromium && chmod -R a+rX /opt/chromium
COPY invoice-studio/*.mjs ./
COPY invoice-studio/migrations ./migrations
COPY invoice-studio/public ./public
COPY invoice-studio/revenue ./revenue
COPY docs/seo/faq-knowledge.json /app/docs/seo/faq-knowledge.json
COPY scripts/partner-journal.json /app/scripts/partner-journal.json
COPY invoice-studio/meet ./meet
COPY invoice-studio/signature ./signature
RUN npm run build:meet && npm prune --omit=dev
COPY site /app/site
RUN mkdir /data && chown node:node /data
USER node
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8080 DATA_DIR=/data
VOLUME /data
EXPOSE 8080
CMD ["node","server.mjs"]
