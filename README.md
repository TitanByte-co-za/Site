# TitanByte website

The complete static website is in [`site/`](site/). It contains 22 content pages, a branded 404 page, and the styles, scripts, fonts, and artwork used by the site.

## Preview locally

Install Python 3, then open [`START_TITANBYTE.bat`](START_TITANBYTE.bat) on Windows or run `python serve-local.py` from the repository root. Open [the local preview](http://127.0.0.1:8080/). No npm install or build step is required.

The preview serves `site/` as its document root. Use the server to browse the pages, since the site’s navigation and asset paths start at the web root. The server redirects `localhost` to `127.0.0.1` to keep theme preferences on one origin.

## Architecture

| Source | What it does |
| --- | --- |
| [`site/index.html`](site/index.html) | Homepage with nine capability previews, a dashboard, and a three-row partner showcase |
| [`site/assets/style.css`](site/assets/style.css) | Layout, responsive rules, light and dark palettes, branding, and motion styles |
| [`site/assets/app.js`](site/assets/app.js) | Theme persistence, mobile navigation, homepage previews, text fades and rolls, partner animation, disclosures, and enquiry form |
| [`site/assets/atmosphere.js`](site/assets/atmosphere.js) | Theme-aware ASCII background, static fallback, and lazy-loaded footer crowd |
| [`site/assets/gradient-ascii.js`](site/assets/gradient-ascii.js) | WebGL Gradient ASCII rendering and cursor effects |
| [`site/assets/glass-optics.js`](site/assets/glass-optics.js) | Live backdrop displacement and color dispersion for glass panels |
| [`site/assets/`](site/assets/) | Light and dark logos, TB favicon, image placeholders, crowd artwork, fonts, and third-party licenses |
| [`serve-local.py`](serve-local.py) | Local development server with fresh asset loads and a branded 404 response |
| [`site/.htaccess`](site/.htaccess), [`robots.txt`](site/robots.txt), [`sitemap.xml`](site/sitemap.xml) | Apache cache settings, crawl settings, and the canonical route index |

Each route has its own HTML, metadata, and navigation markup, and uses the shared assets above. Update the corresponding HTML files when changing a shared header or footer. The hero uses Druk Condensed Super where it is installed locally and bundles Anton as its fallback.

The **Start a plan** form at `/contact/#quotation` prepares an enquiry in the visitor’s email app. The visitor reviews and sends the message there.

## Route map

| Route | Source and purpose |
| --- | --- |
| `/` | [Home](site/index.html) · Capabilities, dashboard, and project entry points |
| `/products/` | [Products](site/products/index.html) · Software concepts, capabilities, and integrations |
| `/solutions/` | [Solutions](site/solutions/index.html) · Business needs and possible solutions |
| `/services/` | [Services](site/services/index.html) · Service catalogue, delivery process, and FAQ |
| `/services/web-development/` | [Web development](site/services/web-development/index.html) |
| `/services/software-development/` | [Custom software development](site/services/software-development/index.html) |
| `/services/saas-development/` | [SaaS development](site/services/saas-development/index.html) |
| `/services/app-development/` | [Application development](site/services/app-development/index.html) |
| `/services/automation/` | [AI and automation](site/services/automation/index.html) |
| `/services/hosting/` | [Hosting and maintenance](site/services/hosting/index.html) |
| `/services/seo/` | [SEO and analytics](site/services/seo/index.html) |
| `/work/` | [Our Work](site/work/index.html) · Illustrative projects and interfaces |
| `/pricing/` | [Pricing](site/pricing/index.html) · Project scope, quotations, and FAQ |
| `/about/` | [About](site/about/index.html) · Company story, values, and information |
| `/contact/` | [Contact](site/contact/index.html) · Enquiry at `#quotation` and consultation at `#consultation` |
| `/resources/` | [Resources](site/resources/index.html) · Guides, documentation, and FAQ |
| `/support/` | [Support](site/support/index.html) · Reporting and resolving issues |
| `/security/` | [Security](site/security/index.html) · Security considerations |
| `/legal/accessibility/` | [Accessibility](site/legal/accessibility/index.html) |
| `/legal/cookies/` | [Cookies](site/legal/cookies/index.html) |
| `/legal/privacy/` | [Privacy](site/legal/privacy/index.html) |
| `/legal/terms/` | [Terms](site/legal/terms/index.html) |
| `/404.html` | [Branded 404](site/404.html) · Missing-page view |

## Deployment

On Apache, publish the **contents** of [`site/`](site/), including `.htaccess`, to the domain’s document root. Its cache directives require Apache’s `mod_headers`. Check HTTPS, a nested route, the enquiry form, and a missing-page URL on the target host.

Before public deployment, review the draft legal copy, company details, illustrative work, and enquiry handling. Keep the crawl settings and canonical URLs aligned with the production domain.

The repository is private, and GitHub Pages is unavailable for it on the current organization plan. Team members can clone the repository or download [the offline snapshot](TitanByte-Site.zip) and use the local preview. The committed `site/` directory is the source of truth.
