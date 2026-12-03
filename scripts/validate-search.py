from argparse import ArgumentParser
import csv
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import unicodedata
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, build_opener, urlopen
from xml.etree import ElementTree as ET

root=Path(__file__).resolve().parents[1]
docs=root/'docs/seo'
domain='https://titanbyte.co.za'
args=ArgumentParser()
args.add_argument('--base',default='http://127.0.0.1:8092')
base=args.parse_args().base.rstrip('/')

class Page(HTMLParser):
    def __init__(self):
        super().__init__(); self.current=None; self.headings=[]; self.faq=[]; self.title=''; self.meta=''; self.canonical=''
        self.intro=''; self.noindex=False; self.hidden=False; self.links=[]; self.schema=[]; self.ids=set()
    def handle_starttag(self,tag,attrs):
        attr=dict(attrs)
        if attr.get('id'): self.ids.add(attr['id'])
        if tag in ('h1','title','summary') or 'data-offer-description' in attr or tag=='script' and attr.get('type')=='application/ld+json':
            self.current=tag
            self.text=''
            self.hidden='hidden' in attr or attr.get('aria-hidden')=='true'
        if tag=='meta' and attr.get('name')=='description': self.meta=attr.get('content','')
        if tag=='meta' and attr.get('name')=='robots': self.noindex='noindex' in attr.get('content','').lower()
        if tag=='link' and attr.get('rel')=='canonical': self.canonical=attr.get('href')
        if tag=='a' and 'href' in attr: self.links.append(attr['href'])
    def handle_data(self,data):
        if self.current: self.text+=data
    def handle_endtag(self,tag):
        if tag!=self.current: return
        value=' '.join(self.text.split())
        if tag=='h1': self.headings.append((value,self.hidden))
        elif tag=='title': self.title=value
        elif tag=='summary': self.faq.append(value)
        elif tag=='script': self.schema.append(json.loads(self.text))
        else: self.intro=value
        self.current=None

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args): return None

def fetch(path):
    with urlopen(base+path,timeout=8) as response:
        assert response.status==200
        return response.read()
def parse(path):
    page=Page()
    page.feed(fetch(path).decode('utf8'))
    return page
index=ET.fromstring(fetch('/sitemap.xml'))
urls=[node.text for node in index.iter() if node.tag.endswith('}loc')]
assert len(urls)==len(set(urls)), 'Duplicate sitemap URL'
inventory={row['route']:row for row in csv.DictReader((docs/'service-page-inventory.csv').open(encoding='utf8'))}
rows=[]; titles=set(); descriptions=set(); pages={}
for url in urls:
    route=urlsplit(url).path
    assert route and url==domain+route and not route.startswith(('/account/','/admin/','/api/')),url
    page=parse(route); pages[route]=page
    assert page.canonical==url and not page.noindex and len(page.headings)==1 and not page.headings[0][1], (route,page.canonical,page.headings,page.noindex)
    assert page.title and page.title not in titles and page.meta and page.meta not in descriptions, (route,page.title,page.meta)
    titles.add(page.title); descriptions.add(page.meta)
    if route not in inventory: continue
    offer=inventory[route]; keyword=offer['primary_intent'].lower()
    slug=re.sub(r'[^a-z0-9]+','-',keyword).strip('-')
    assert route.rstrip('/').endswith('/'+slug), (route,keyword)
    assert all(keyword in item.lower() for item in (page.title,page.meta,page.headings[0][0])), (route,keyword)
    assert keyword in page.intro.lower() and 'TitanByte' in page.intro and 'Johannesburg' in page.intro,route
    assert page.schema and any('BreadcrumbList' in str(item) for item in page.schema),route
    assert len(set(page.faq))==len(page.faq) and len(page.faq)>=int(offer['faq_count']),route
    count=sum(character.isalnum() for character in unicodedata.normalize('NFC',page.intro))
    rows.append((route,page.intro,count,'PASS' if count==300 else 'FAIL',len(page.faq)))
assert set(inventory)<=set(pages), 'Missing indexable offers'
aliases=json.loads((root/'invoice-studio/revenue/public-redirects.json').read_text(encoding='utf8'))
for path,target in aliases.items():
    assert path not in pages
    try:
        build_opener(NoRedirect()).open(base+path+'?preview=1',timeout=5)
    except HTTPError as error:
        assert error.code==301 and error.headers['Location']==target+'?preview=1',(path,error.code,error.headers['Location'])
    else:
        raise AssertionError(path+' did not send a permanent redirect')
discovered=set()
for route,page in pages.items():
    for link in page.links:
        if link.startswith('/') and not link.startswith('//'):
            parts=urlsplit(link)
            assert parts.path not in aliases,(route,link)
            if parts.path in pages: discovered.add(parts.path)
            if parts.path in pages and parts.fragment: assert parts.fragment in pages[parts.path].ids,(route,link)
            if parts.path not in pages and parts.path.startswith(('/legal/','/account/')):
                with urlopen(base+parts.path,timeout=5) as response: assert response.status==200,(route,link)
assert set(inventory)<=discovered, sorted(set(inventory)-discovered)
with (docs/'content-validation-report.csv').open('w',encoding='utf8',newline='') as report:
    writer=csv.writer(report); writer.writerow(['route','description','count','result','faqs']); writer.writerows(rows)
assert all(row[3]=='PASS' for row in rows),[row for row in rows if row[3]=='FAIL']
print(f'{len(urls)} raw HTTP sitemap pages, {len(rows)} keyword-aligned offers, {sum(row[4] for row in rows)} unique page FAQs and {len(aliases)} permanent redirects')
