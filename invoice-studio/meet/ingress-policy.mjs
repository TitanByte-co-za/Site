function requireMatch(source, expression, message) {
  const match = source.match(expression);
  if (!match) throw new Error(message);
  return match;
}

export function validateMeetIngressConfiguration(caddyfile, composeFile) {
  const caddy = caddyfile.replaceAll('\r\n', '\n');
  const compose = composeFile.replaceAll('\r\n', '\n');
  const siteStart = caddy.indexOf('{$MEET_DOMAIN} {');
  const rtcStart = caddy.indexOf('{$MEET_RTC_DOMAIN} {');
  if (siteStart < 0 || rtcStart <= siteStart)
    throw new Error('Caddy must define the site and RTC domains in order.');

  const site = caddy.slice(siteStart, rtcStart);
  const rtc = caddy.slice(rtcStart);
  if (/^\s*import\b/m.test(caddy))
    throw new Error(
      'Caddy imports are not allowed in the reviewed ingress file.',
    );
  requireMatch(
    site,
    /@webhook\s+path\s+\/meet\/hooks\s+\/meet\/hooks\/\*\s+respond\s+@webhook\s+404\b/,
    'The public site domain must deny direct Meet webhook access.',
  );
  requireMatch(
    site,
    /reverse_proxy\s+127\.0\.0\.1:8080\b/,
    'The site domain must proxy to the loopback TitanByte gateway.',
  );
  requireMatch(
    rtc,
    /@signal\s+path\s+\/rtc\s+\/rtc\/\*/,
    'The RTC ingress must match only the signaling paths.',
  );
  const authorizedHandle = requireMatch(
    rtc,
    /handle\s+@signal\s*\{\s*forward_auth\s+127\.0\.0\.1:8080\s*\{\s*uri\s+\/meet\/hooks\/signal\s*\}\s*reverse_proxy\s+127\.0\.0\.1:7880\s*\}/,
    'RTC signaling must pass loopback forward_auth before proxying to LiveKit.',
  );
  if (
    !/^\s*respond\s+404\b/m.test(
      rtc.slice(authorizedHandle.index + authorizedHandle[0].length),
    )
  )
    throw new Error(
      'The RTC domain must deny every path outside the authorized signaling handler.',
    );
  const reverseProxies = caddy.match(/^\s*reverse_proxy\s+\S+/gm) || [];
  if (
    reverseProxies.length !== 2 ||
    !reverseProxies.some((line) =>
      /reverse_proxy\s+127\.0\.0\.1:8080\b/.test(line),
    ) ||
    !reverseProxies.some((line) =>
      /reverse_proxy\s+127\.0\.0\.1:7880\b/.test(line),
    )
  )
    throw new Error(
      'Caddy must contain only the site gateway and protected LiveKit proxies.',
    );

  const serviceStart = compose.indexOf('services:\n');
  const appStart = compose.indexOf('  titanbyte:\n', serviceStart);
  const liveKitStart = compose.indexOf('  livekit:\n', appStart);
  const ingressStart = compose.indexOf('  ingress:\n', liveKitStart);
  const volumeStart = compose.indexOf('volumes:\n', ingressStart);
  if (
    [serviceStart, appStart, liveKitStart, ingressStart, volumeStart].some(
      (index) => index < 0,
    )
  )
    throw new Error(
      'Production Compose must define gateway, LiveKit and Caddy services.',
    );

  const app = compose.slice(appStart, liveKitStart);
  const liveKit = compose.slice(liveKitStart, ingressStart);
  const ingress = compose.slice(ingressStart, volumeStart);
  for (const [service, name] of [
    [app, 'gateway'],
    [liveKit, 'LiveKit'],
    [ingress, 'Caddy'],
  ])
    requireMatch(
      service,
      /^\s+network_mode:\s*host\s*$/m,
      `The production ${name} service must use the reviewed host-network layout.`,
    );
  requireMatch(
    app,
    /^\s+HOST:\s*127\.0\.0\.1\s*$/m,
    'The production gateway must bind to loopback.',
  );
  requireMatch(
    app,
    /^\s+TRUST_SINGLE_PROXY:\s*["']?1["']?\s*$/m,
    'The production gateway must trust exactly the loopback reverse-proxy hop.',
  );
  requireMatch(
    app,
    /^\s+-\s+studio:\/data\s*$/m,
    'The gateway database volume must remain persistent at /data.',
  );
  requireMatch(
    app,
    /^\s+stop_grace_period:\s*(?:3[1-9]|[4-9]\d|[1-2]\d{2}|300)s\s*$/m,
    'The production gateway stop grace must exceed its default 30-second shutdown drain.',
  );
  requireMatch(
    app,
    /^\s+test:\s+\["CMD","node","-e","fetch\('http:\/\/127\.0\.0\.1:8080\/api\/meet\/readyz'\)/m,
    'The production gateway healthcheck must require Meet media readiness.',
  );
  requireMatch(
    liveKit,
    /^\s+image:\s*livekit\/livekit-server:v\d+\.\d+\.\d+\s*$/m,
    'The production LiveKit image must use an explicit version tag.',
  );
  requireMatch(
    ingress,
    /^\s+image:\s*caddy:\d+\.\d+\.\d+\s*$/m,
    'The production Caddy image must use an explicit version tag.',
  );
  requireMatch(
    ingress,
    /^\s+depends_on:\s*\n\s+titanbyte:\s*\n\s+condition:\s*service_healthy\s*$/m,
    'Caddy must wait until the gateway and Meet media are healthy.',
  );
  requireMatch(
    site,
    /reverse_proxy\s+127\.0\.0\.1:8080\s*\{\s*health_uri\s+\/api\/meet\/readyz\s+health_interval\s+5s\s+health_timeout\s+3s\s*\}/,
    'The public proxy must stop routing to a gateway that is not Meet-ready.',
  );
  if (/^\s*(?:ports|expose)\s*:/m.test(compose))
    throw new Error(
      'The host-network production services must not publish Docker ports.',
    );

  return true;
}
