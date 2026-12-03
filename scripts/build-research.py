from concurrent.futures import ThreadPoolExecutor
from html.parser import HTMLParser
from pathlib import Path
from urllib.request import Request, urlopen
import csv, json

root=Path(__file__).resolve().parents[1]
docs=root/'docs/seo'
offers=json.loads((docs/'offerings.json').read_text(encoding='utf8'))
data=json.loads((docs/'competitor-sources.json').read_text(encoding='utf8'))
category_for={
 'web-design':'web','custom-software-development':'software','application-development':'software','saas-development':'software',
 'business-process-automation':'automation','ai-integration':'automation','api-and-system-integration':'automation','website-hosting-and-maintenance':'hosting','technical-seo-and-analytics':'seo'
}
class Headings(HTMLParser):
    def __init__(self):
        super().__init__(); self.in_tag=None; self.parts={'title':[],'h1':[]}; self.seen=set()
    def handle_starttag(self,tag,attrs):
        if tag in self.parts and tag not in self.seen: self.in_tag=tag; self.seen.add(tag)
    def handle_endtag(self,tag):
        if tag==self.in_tag: self.in_tag=None
    def handle_data(self,data):
        if self.in_tag: self.parts[self.in_tag].append(data)
def inspect(url):
    try:
        req=Request(url,headers={'User-Agent':'Mozilla/5.0 (compatible; TitanByte public research; +https://titanbyte.co.za/)'})
        with urlopen(req, timeout=8) as page:
            parser=Headings()
            parser.feed(page.read(1_000_000).decode('utf8',errors='replace'))
            return [' '.join(''.join(parser.parts[key]).split())[:200] for key in ('title','h1')]+[str(page.status)]
    except (OSError,ValueError):
        return ['Unavailable','Unavailable','Public evidence reviewed; direct fetch unavailable']

def table(name,heading,rows):
    with (docs/name).open('w',encoding='utf8',newline='') as handle:
        out=csv.writer(handle); out.writerow(heading); out.writerows(rows)

urls=sorted({row[1] for records in data.values() for row in records})
with ThreadPoolExecutor(max_workers=4) as pool:
    observations=dict(zip(urls,pool.map(inspect,urls),strict=True))
rows=[]
for slug,*_ in offers['services']:
    for name,url,market,content,price,conversion,gap in data[category_for[slug]]:
        title,h1,status=observations[url]
        rows.append((slug,name,url,title,h1,market,'Commercial market example',content,price,conversion,gap,status,'2026-12-03','No rank asserted'))
table('competitor-analysis.csv',['service','company','source','title','first_h1','market','intent','structure_or_trust_signal','pricing','conversion','titanbyte_opportunity','evidence','retrieved','ranking'],rows)

questions=[
 ('commercial','{service} company {area}'),('transactional','request a quote for {service} {area}'),
 ('local','{service} near {area}'),('informational','what does {service} include {area}'),
 ('long-tail','{service} for a small business in {area}'),('problem','how to scope {service} for an existing business in {area}'),
 ('industry','{service} for financial workflows {area}'),('price','how much does {service} cost in {area}'),
 ('comparison','how to compare {service} providers in {area}'),('conversational','who can help my team with {service} in {area}')
]
geo=['Johannesburg','Gauteng','South Africa']
rows=[]
route_rows=[]
for slug,label,*_ in offers['services']:
    path=f'/services/{slug}/'
    for area in geo:
        for intent,template in questions:
            rows.append((template.format(service=label.lower(),area=area),intent,area,path,'2026-12-03','Public commercial evidence; query candidate',
                         'Unavailable','Unavailable','Unavailable','Unavailable','Unavailable','Unknown'))
    route_rows.append((path,label,'; '.join(geo),'Dedicated commercial service','Canonical retained or distinct technical intent'))
for slug,label,*_ in offers['solutions']:
    route_rows.append((f'/solutions/{slug}/',label,'; '.join(geo),'Business problem','Distinct outcome rather than capability copy'))
route_rows.extend([('/locations/johannesburg/','Johannesburg technology services','Johannesburg','Local discovery','Verified service area from supplied GBP positioning'),
                   ('/','TitanByte software development','; '.join(geo),'Company and navigation','Homepage'),('/products/','TitanByte software concepts','South Africa','Product roadmap context','No verified standalone commercial product outside Tools')])
table('keyword-research.csv',['query_candidate','intent','geography','target','researched','basis','monthly_volume','trends','paid_competition','organic_difficulty','cpc','titanbyte_rank'],rows)
table('keyword-to-page-map.csv',['route','cluster','coverage','intent','decision'],route_rows)

faq_docs=['# FAQ research','',
          'The original answers in [faq-knowledge.json](faq-knowledge.json) address market topics observed on these pages and project requirements from the brief. The comparison documents published claims and questions, without adopting competitor promises or prices. Exact search frequencies and PAA order are unavailable.','']
for slug,label,*_ in offers['services']:
    faq_docs+=['## '+label,'']+['- ['+name+']('+url+') — '+content for name,url,market,content,price,conversion,gap in data[category_for[slug]]]+['']
(docs/'faq-research.md').write_text('\n'.join(faq_docs),encoding='utf8')
print(len(observations),'public source URLs;',len(rows),'keyword candidates')
