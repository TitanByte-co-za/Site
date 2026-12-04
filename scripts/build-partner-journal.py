"""Build partner articles from editorial data and the Partner Journal site shell."""
from html import escape
from json import dumps, loads
from pathlib import Path
import re
from urllib.parse import quote

ROOT = Path(__file__).resolve().parents[1]
JOURNAL = ROOT / "site/partnerships"
ORIGIN = "https://titanbyte.co.za"


def link(label, href, css=""):
    attribute = f' class="{css}"' if css else ""
    return f'<a{attribute} href="{escape(href)}">{escape(label)} <svg class="arrow-northeast" aria-hidden="true" focusable="false" width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12 12 4M6 4h6v6"/></svg></a>'


def notes(items):
    return "\n".join(f"<li><h3>{escape(title)}</h3><p>{escape(body)}</p></li>" for title, body in items)


def actions(url, title):
    destinations = [
        ("WhatsApp", f"https://wa.me/?text={quote(title + ' ' + url)}"),
        ("Facebook", f"https://www.facebook.com/sharer/sharer.php?u={quote(url, safe='')}"),
        ("LinkedIn", f"https://www.linkedin.com/sharing/share-offsite/?url={quote(url, safe='')}"),
        ("Email", f"mailto:?subject={quote(title)}&body={quote(url)}"),
    ]
    return f"""<div class="journal-actions">
<button type="button" class="journal-button" data-journal-like aria-pressed="false" hidden>
<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 8.8c0 4.4-8.8 9.7-8.8 9.7S3.2 13.2 3.2 8.8a4.7 4.7 0 0 1 8.8-2.3 4.7 4.7 0 0 1 8.8 2.3Z"/></svg><span>Like</span></button>
<span class="journal-like-total" data-journal-like-count hidden></span>
<p class="journal-like-status" data-journal-like-status role="status"></p>
<details class="journal-share" data-native-disclosure><summary class="journal-button">
<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3m-4 4 4-4 4 4M5 12v8h14v-8"/></svg>Share</summary>
<div class="journal-share-menu"><button type="button" data-journal-native hidden>More sharing options</button>
{''.join(link(label, href) for label, href in destinations)}
<label>Article link <input type="url" value="{url}" readonly data-journal-url></label>
<button type="button" data-journal-copy hidden>Copy link</button>
<p role="status" data-journal-status></p></div></details>
</div>"""


def article(partner, url):
    slug = partner["slug"]
    asset = f"/assets/partners/{slug}"
    name = escape(partner["name"])
    steps = "\n".join(
        f"<li><h3>{escape(title)}</h3><p>{escape(body)}</p>{link(label, href, 'link')}</li>"
        for title, body, label, href in partner["steps"]
    )
    contacts = "\n".join(link(label, href, "btn" if index == 0 else "journal-button")
                         for index, (label, href) in enumerate(partner["contact"]))
    reviews = partner.get("reviews")
    review = (
        f"""<section class="journal-section" aria-labelledby="journal-reviews">
        <h2 id="journal-reviews">What customers say</h2><ul class="journal-notes">{notes(reviews["highlights"])}</ul>
        <p>{link(reviews["source_label"], reviews["source"], "link")}</p></section>"""
        if reviews else ""
    )
    return f"""<main id="main" class="wrap partner-journal">
<div class="breadcrumb"><a href="/">Home</a> / <a href="/partnerships/">Partner Journal</a></div>
<article data-partner="{slug}" aria-labelledby="partner-title">
<header class="journal-header">
<div class="journal-identity"><div class="journal-logo"><img src="{escape(partner["logo"])}" alt="{name} logo"></div>
<div><div class="eyebrow">{escape(partner["category"])}</div><h1 id="partner-title">{name}</h1></div></div>
<p class="journal-intro">{escape(partner["description"])}</p>
<div class="journal-actions">{link(partner["primary"][0], partner["primary"][1], "btn")}{actions(url, partner["name"])}</div>
</header>
<figure class="journal-media" id="journal-video">
<video controls playsinline preload="none" width="1200" height="630" poster="{asset}-poster.webp"
aria-label="{name} website preview" aria-describedby="journal-video-caption">
<source src="{asset}-showcase.mp4" type="video/mp4">
<a href="{asset}-showcase.mp4">Download the website preview</a></video>
<figcaption id="journal-video-caption"><strong>10-second website tour</strong><span>{escape(partner["tour"])}</span></figcaption>
</figure>
<div class="journal-reading">
<section class="journal-section" aria-labelledby="journal-likes">
<h2 id="journal-likes">What TitanByte likes about {name}</h2>
<p>{escape(partner["editorial"])}</p>
<ul class="journal-notes">{notes(partner["design"])}</ul>
</section>
<section class="journal-section" aria-labelledby="journal-offer">
<h2 id="journal-offer">{escape(partner["offer_title"])}</h2>
<ul class="journal-notes">{notes(partner["offer"])}</ul>
</section>
{review}
<section class="journal-section" aria-labelledby="journal-route">
<h2 id="journal-route">{escape(partner["route_title"])}</h2>
<ol class="journal-steps">{steps}</ol>
</section>
<section class="journal-contact" aria-labelledby="journal-contact">
<h2 id="journal-contact">{escape(partner["contact_title"])}</h2>
<p>{escape(partner["contact_note"])}</p>
<div class="journal-actions">{contacts}</div>
</section>
<p class="journal-back"><a class="link" href="/partnerships/">← All partner stories</a></p>
</div>
</article></main>"""


def build(partner, shell):
    slug = partner["slug"]
    url = f"{ORIGIN}/partnerships/{slug}/"
    image = f"{ORIGIN}/assets/partners/{slug}-share.jpg"
    title = escape(partner["title"] + " | TitanByte")
    description = escape(partner["description"])
    prefix, suffix = re.split(r"<main\b.*?</main>", shell, maxsplit=1, flags=re.S)
    prefix = re.sub(r"<title>.*?</title>", f"<title>{title}</title>", prefix, count=1)
    replacements = {
        "description": description, "og:type": "article", "og:title": title,
        "og:description": description, "og:url": url,
    }
    for key, value in replacements.items():
        prefix = re.sub(rf'((?:name|property)="{re.escape(key)}" content=")[^"]*',
                        lambda match: match[1] + value, prefix, count=1)
    prefix = re.sub(r'(<link rel="canonical" href=")[^"]*', lambda match: match[1] + url, prefix)
    metadata = "".join(f'<meta property="{key}" content="{value}">\n' for key, value in {
        "og:image": image, "og:image:width": 1200, "og:image:height": 630,
        "og:image:alt": escape(partner["name"] + " homepage with the TitanByte logo below"),
    }.items())
    metadata += f'<meta name="twitter:card" content="summary_large_image">\n<meta name="twitter:image" content="{image}">\n'
    prefix = re.sub(r'<meta name="twitter:(?:card|image)"[^>]*>\s*', "", prefix)
    schema = {
        "@context": "https://schema.org", "@type": "Article", "headline": partner["title"],
        "description": partner["description"], "mainEntityOfPage": url, "image": image,
        "datePublished": partner["published"], "dateModified": partner["updated"],
        "publisher": {"@id": ORIGIN + "/#organization"}, "author": {"@id": ORIGIN + "/#organization"},
    }
    prefix = re.sub(r'(<script type="application/ld\+json">).*?(</script>)',
                    lambda match: match[1] + dumps(schema, ensure_ascii=False).replace("<", "\\u003c") + match[2],
                    prefix, count=1, flags=re.S)
    prefix = prefix.replace("</head>", metadata + '</head>')
    target = JOURNAL / slug / "index.html"
    target.parent.mkdir(exist_ok=True)
    target.write_text(prefix + article(partner, url) + suffix, encoding="utf-8", newline="\n")


if __name__ == "__main__":
    shell = (JOURNAL / "index.html").read_text(encoding="utf-8")
    for partner in loads((Path(__file__).with_name("partner-journal.json")).read_text(encoding="utf-8-sig")):
        build(partner, shell)
