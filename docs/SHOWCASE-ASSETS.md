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
