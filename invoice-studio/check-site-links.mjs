import { readdir, readFile, stat } from 'node:fs/promises';
import { dirname, extname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const siteRoot = resolve(repositoryRoot, 'site');
const invoiceStudioRoot = resolve(repositoryRoot, 'invoice-studio', 'public');
const meetPublicRoot = resolve(
  repositoryRoot,
  'invoice-studio',
  'meet',
  'public',
);
const signatureStudioRoot = resolve(
  repositoryRoot,
  'invoice-studio',
  'signature',
  'public',
);
const internalHosts = new Set(['titanbyte.co.za', 'www.titanbyte.co.za']);
const htmlFiles = [];
const htmlTargetFiles = [];

async function collectHtml(directory, output) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) await collectHtml(path, output);
    else if (entry.isFile() && extname(path).toLowerCase() === '.html') {
      output.push(path);
    }
  }
}

function getAttributes(tagSource) {
  const attributes = new Map();
  const source = tagSource.replace(/^<[^\s/>]+/, '').replace(/\/?\s*>$/, '');
  const attributePattern =
    /([^\s"'=<>`]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;

  for (const match of source.matchAll(attributePattern)) {
    const name = match[1].toLowerCase();
    const value = match[2] ?? match[3] ?? match[4] ?? '';
    attributes.set(name, value);
  }

  return attributes;
}

function listElements(html) {
  const withoutComments = html.replace(/<!--[\s\S]*?-->/g, '');
  const withoutEmbeddedText = withoutComments.replace(
    /<(script|style)\b([^>]*)>[\s\S]*?<\/\1\s*>/gi,
    (_match, tagName, attributes) => `<${tagName}${attributes}>`,
  );
  const elements = [];

  for (const match of withoutEmbeddedText.matchAll(/<[a-z][^>]*>/gi)) {
    elements.push(getAttributes(match[0]));
  }

  return elements;
}

function listTargets(html) {
  const targets = [];
  for (const attributes of listElements(html)) {
    for (const attributeName of ['href', 'src', 'action', 'poster']) {
      const value = attributes.get(attributeName)?.trim();
      if (value) targets.push({ attributeName, value });
    }
  }

  return targets;
}

function pagePathForUrl(url) {
  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    return null;
  }

  if (!pathname.startsWith('/')) return null;
  const routeRoots = [
    ['/tools/invoice-studio', invoiceStudioRoot, 'index.html'],
    ['/tools/email-signature-studio', signatureStudioRoot, 'index.html'],
    ['/tools/meet', meetPublicRoot, 'landing.html'],
    ['/meet/assets', meetPublicRoot, null],
  ];

  if (pathname === '/meet/dashboard')
    return resolve(meetPublicRoot, 'app.html');
  for (const [prefix, root, defaultDocument] of routeRoots) {
    if (pathname !== prefix && !pathname.startsWith(`${prefix}/`)) continue;
    const suffix = pathname.slice(prefix.length).replace(/^\/+/, '');
    const candidate = resolve(root, suffix || defaultDocument || '.');
    const withinRoot = relative(root, candidate);
    return withinRoot.startsWith(`..${sep}`) || withinRoot === '..'
      ? null
      : candidate;
  }

  if (pathname === '/meet' || pathname.startsWith('/meet/'))
    return resolve(meetPublicRoot, 'app.html');

  const candidate = resolve(siteRoot, `.${pathname}`);
  const withinSite = relative(siteRoot, candidate);
  return withinSite.startsWith(`..${sep}`) || withinSite === '..'
    ? null
    : candidate;
}

await collectHtml(siteRoot, htmlFiles);
for (const root of [invoiceStudioRoot, meetPublicRoot, signatureStudioRoot]) {
  await collectHtml(root, htmlTargetFiles);
}

const pageIndexes = new Map();
for (const path of [...htmlFiles, ...htmlTargetFiles]) {
  const html = await readFile(path, 'utf8');
  const ids = new Set(
    listElements(html)
      .map((attributes) => attributes.get('id'))
      .filter(Boolean),
  );
  pageIndexes.set(path, { html, ids });
}

const issues = [];
let checkedTargets = 0;

for (const sourcePath of htmlFiles) {
  const { html } = pageIndexes.get(sourcePath);
  const publicPath = `/${relative(siteRoot, sourcePath).split(sep).join('/')}`;
  const sourceUrl = new URL(publicPath, 'https://titanbyte.co.za');

  for (const { attributeName, value } of listTargets(html)) {
    let targetUrl;
    try {
      targetUrl = new URL(value, sourceUrl);
    } catch {
      issues.push(
        `${relative(repositoryRoot, sourcePath)}: invalid ${attributeName} ${JSON.stringify(value)}`,
      );
      continue;
    }

    if (
      !['http:', 'https:'].includes(targetUrl.protocol) ||
      !internalHosts.has(targetUrl.hostname.toLowerCase())
    ) {
      continue;
    }

    const targetPath = pagePathForUrl(targetUrl);
    if (!targetPath) {
      issues.push(
        `${relative(repositoryRoot, sourcePath)}: target escapes site root: ${JSON.stringify(value)}`,
      );
      continue;
    }

    let targetFile = targetPath;
    let targetStats;
    try {
      targetStats = await stat(targetFile);
    } catch {
      if (!extname(targetPath)) {
        try {
          targetFile = resolve(targetPath, 'index.html');
          targetStats = await stat(targetFile);
        } catch {
          targetStats = null;
        }
      }
    }

    if (targetStats?.isDirectory()) {
      try {
        targetFile = resolve(targetPath, 'index.html');
        targetStats = await stat(targetFile);
      } catch {
        targetStats = null;
      }
    }

    if (!targetStats?.isFile()) {
      issues.push(
        `${relative(repositoryRoot, sourcePath)}: missing ${attributeName} target ${JSON.stringify(value)}`,
      );
      continue;
    }

    checkedTargets += 1;
    if (targetUrl.hash && ['href', 'action'].includes(attributeName)) {
      let fragment;
      try {
        fragment = decodeURIComponent(targetUrl.hash.slice(1));
      } catch {
        issues.push(
          `${relative(repositoryRoot, sourcePath)}: invalid fragment in ${JSON.stringify(value)}`,
        );
        continue;
      }
      if (fragment && extname(targetFile).toLowerCase() === '.html') {
        const targetPage = pageIndexes.get(targetFile);
        if (!targetPage?.ids.has(fragment)) {
          issues.push(
            `${relative(repositoryRoot, sourcePath)}: missing fragment #${fragment} in ${relative(repositoryRoot, targetFile)}`,
          );
        }
      }
    }
  }
}

if (issues.length) {
  process.stderr.write(`${issues.join('\n')}\n`);
  process.stderr.write(
    `Found ${issues.length} broken internal reference(s) across ${htmlFiles.length} HTML files.\n`,
  );
  process.exitCode = 1;
} else {
  console.log(
    `Validated ${checkedTargets} internal references across ${htmlFiles.length} HTML files.`,
  );
}
