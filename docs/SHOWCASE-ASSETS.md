# Homepage showcase assets

The nine 160 × 160 WebP tiles under `site/assets/showcase/` are original concept artwork made with the built-in ImageGen tool. They illustrate TitanByte’s service categories. The two larger website images on Our Work are browser captures of the live projects.

## ImageGen prompt set

Shared direction for each tile: product mockup, single premium square concept render for a 64-pixel thumbnail. Deep ink-blue stage, prismatic electric cobalt #164dff, brushed titanium, cool porcelain highlights, controlled softbox reflections and lightly frosted glass. Center a subject with a few strong shapes for small sizes. Exclude borders, lettering, logos, people, identifiable third-party interfaces and business data.

- `software.webp` — a precisely machined cobalt software module with connected layered glass logic panels and three luminous nodes.
- `web.webp` — a floating premium browser frame with an abstract cream-and-cobalt page layout and an asymmetric bright visual block.
- `apps.webp` — two slim graphite mobile devices with electric-blue interface cards and strong silver reflections.
- `saas.webp` — three glass service layers stacking around a central luminous cobalt cube, organised like a multi-tenant workspace.
- `automation.webp` — three sculptural cobalt nodes joined by a looping illuminated workflow path with a silver junction.
- `hosting.webp` — a compact graphite server tower with three horizontal cobalt status lights and brushed titanium fins.
- `analytics.webp` — a minimalist glass analytics panel with three ascending cobalt columns and one clean silver trend line.
- `solutions.webp` — two interlocking titanium and cobalt shapes meeting around a single luminous join, evoking connected business systems.
- `projects.webp` — a polished cobalt desktop browser and graphite phone set on a low silver plinth like a design portfolio presentation.

## Partner artwork and website captures

- `site/assets/partners/peter-v-pizza.png` is the original user-supplied Peter V’s Pizzeria artwork. `peter-v-pizza-site.webp` captures the public client site. [Peter V’s Pizzeria](https://petervpizza.co.za/)
- `site/assets/partners/brandbuddy.png` is the original user-supplied BrandBuddy Promotions artwork. `brandbuddy-site.webp` captures the public client site. [BrandBuddy Promotions](https://promoafrica.com/brandbuddy.co.za/)

Both supplied logo files retain their original bytes. The homepage applies the monochrome treatment in CSS. The portfolio credits TitanByte’s website work and links directly to each project.

## Homepage motion films

The three five-second clips use the attached motion pitch as a composition reference and the official TitanByte logo for the final frame. The website and stock visuals are original illustrative interfaces. The films use a time-addressable Canvas renderer and frame-exact export following the [Visual Story workflow](https://github.com/smixs/visual-story).

- Overview shows how mobile site friction and conflicting stock information are resolved.
- Web development shows a clipped mobile page becoming a responsive site with a clear enquiry action.
- Inventory software shows conflicting spreadsheet counts converging into an application where a sale updates shared stock.

Source is in scripts/showcase-film.html. Render all three files into site/assets/showcase with python scripts/render-showcases.py and use --pilot to inspect key frames. Export requires Python Playwright, Chromium and FFmpeg.

## Partner Journal articles

The articles are generated from `scripts/partner-journal.json` by `python scripts/build-partner-journal.py`. The journal landing page supplies the shared site shell. Add the new story to the landing gallery and the sitemap when introducing a partner.

For each story, use the partner’s approved brand asset and verify what the public website actually shows. Record the live directory or source URL for any customer feedback, attribute quoted or paraphrased reviews and keep TitanByte’s editorial opinion distinct from customer accounts. Use the optional reviews section when attributable customer feedback is available. Check contact details against the partner’s own site and use a destination that lets readers act on every numbered step.

Pick three source frames that show the landing page, an actual service or product and the action or detail that follows. Add the URLs and optional focus selector to `scripts/render-partner-showcases.py`, then run `python scripts/render-partner-showcases.py` with Python Playwright, Chromium, Pillow and FFmpeg. The live-site captures create a ten-second MP4, a WebP poster and a 1200 × 630 JPEG share card with the TitanByte logo below the homepage capture. Check the frames for load errors, overlays and sensitive information before publishing.

The article publishes the share card through Open Graph and Twitter metadata. Sharing uses the canonical TitanByte URL. The Node gateway stores article votes in SQLite and the journal orders cards by descending vote totals, keeping the published order for ties. A reader can add or remove one vote per article per browser. The gateway uses a signed, HTTP-only preference cookie scoped to the voting API, set on the first like attempt, and saves only a keyed token hash with the vote. Cookie lifetime is one year. The static preview shows the published order. Earlier browser-only reactions are not included in the shared totals.

## About TitanByte artwork

The About page uses original artwork generated with the built-in ImageGen tool. The responsive WebP variants and the social-preview crop are in `site/assets/about/`. The two client project images reuse the original public-site captures from the Partner Journal.

Prompt: Create a final production editorial hero illustration for TitanByte, a South African software engineering and web development company. Landscape 4:3 crop-safe. Photorealistic premium product photography of three substantial translucent cobalt-blue glass plates aligned and interlocked around a single precision-machined titanium core, on a deep navy studio set. One sculptural subject with strong diagonal silhouette, tangible beveled edges, brushed metal grain, restrained electric-blue caustics and a little soft porcelain edge light. The glass and metal must feel physically real. Use vivid TitanByte cobalt #164DFF but keep surrounding field inky navy. Keep the subject centered with generous negative space on all sides so the artwork survives mobile and social crops. Quiet, deliberate, high-end editorial lighting. Do not add text, letters, numbers, logos, people, geographical imagery, charts, screens or watermarks.
