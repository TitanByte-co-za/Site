from pathlib import Path
from html import escape
import csv
import json
import re
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / 'site'
DOCS = ROOT / 'docs' / 'seo'
DOMAIN = 'https://titanbyte.co.za'
ORG = DOMAIN + '/#organization'
DATA = json.loads((DOCS / 'offerings.json').read_text(encoding='utf8'))
SERVICE_META = json.loads((DOCS / 'service-metadata.json').read_text(encoding='utf8'))
REDIRECTS = json.loads((ROOT / 'invoice-studio/revenue/public-redirects.json').read_text(encoding='utf8'))
PREDECESSORS = {new:old for old,new in REDIRECTS.items()}

def read(page):
    return page.read_text(encoding='utf-8-sig')

def write(page, content):
    page.parent.mkdir(parents=True, exist_ok=True)
    page.write_text(content, encoding='utf8')

def update(page, transform):
    content = read(page)
    revised = transform(content)
    if revised != content:
        write(page, revised)

def replace_main(html, main):
    return re.sub(r'<main\b[^>]*>.*?</main>', lambda _: main, html, flags=re.S, count=1)

def button(url, label):
    return f'<a class="btn" href="{escape(url)}">{escape(label)} <span aria-hidden="true">↗</span></a>'

def share_tags(html):
    html=re.sub(r'<meta (?:property|name)="(?:og:image|og:image:alt|twitter:image)" content="[^"]*">\n?', '',html)
    image=DOMAIN+'/assets/titanbyte-social-card.png'
    return html.replace('</head>',f'<meta property="og:image" content="{image}">\n<meta property="og:image:alt" content="TitanByte software development for Johannesburg and South Africa">\n<meta name="twitter:image" content="{image}">\n</head>',1)

def meta(html, route, label, heading, desc, parent, service):
    title = label + (' | Johannesburg' if service else '') + ' | TitanByte'
    canonical = DOMAIN + route
    html = re.sub(r'<title>.*?</title>', lambda _: f'<title>{escape(title)}</title>', html, count=1)
    for tag, value in {'description':desc,'og:title':title,'og:description':desc,'og:url':canonical}.items():
        html = re.sub(r'(<meta (?:name|property)="'+re.escape(tag)+r'" content=")[^"]*(">)',
                      lambda m:m[1]+escape(value)+m[2],html,count=1)
    html = re.sub(r'(<link rel="canonical" href=")[^"]*(">)',lambda m:m[1]+canonical+m[2],html,count=1)
    html = re.sub(r'<meta name="robots" content="[^"]*">\n?', '', html)
    html = re.sub(r'<meta name="twitter:[^"]+" content="[^"]*">\n?', '', html)
    html = re.sub(r'<script type="application/ld\+json">.*?</script>\n?','',html,flags=re.S)
    data = [
        {'@type':'WebPage','@id':canonical+'#webpage','url':canonical,'name':heading,'description':desc,
         'isPartOf':{'@id':DOMAIN+'/#website'},'publisher':{'@id':ORG}},
        {'@type':'BreadcrumbList','itemListElement':[
            {'@type':'ListItem','position':i,'name':name,'item':DOMAIN+url}
            for i,(name,url) in enumerate([('Home','/'),*([parent] if parent else []),(label,route)],1)]}
    ]
    if service:
        data.append({'@type':'Service','@id':canonical+'#service','serviceType':label,'name':label,'url':canonical,
                     'provider':{'@id':ORG},'areaServed':[{'@type':typ,'name':name} for typ,name in
                     [('City','Johannesburg'),('AdministrativeArea','Gauteng'),('Country','South Africa')]]})
    social = f'<meta name="twitter:card" content="summary">\n<meta name="twitter:title" content="{escape(title)}">\n<meta name="twitter:description" content="{escape(desc)}">\n'
    return share_tags(html.replace('</head>',social+'<script type="application/ld+json">'+json.dumps({'@context':'https://schema.org','@graph':data},ensure_ascii=False)+'</script>\n</head>',1))

def hero(label, heading, desc, url, cta):
    return f'<section class="pagehero reveal"><div class="eyebrow">{escape(label)}</div><h1>{escape(heading)}</h1><p>{escape(desc)}</p>{button(url,cta)}</section>'

def breadcrumb(parent, label):
    return f'<div class="breadcrumb"><a href="/">Home</a> / <a href="{parent[1]}">{parent[0]}</a> / {escape(label)}</div>'

def section(title, body):
    return f'<section class="section"><h2>{escape(title)}</h2>{body}</section>'

def text(value):
    return f'<p>{escape(value)}</p>'

def contact(slug):
    return '/contact/?service='+slug+'#quick-enquiry'

service_parent = ('Services','/services/')
solution_parent = ('Solutions','/solutions/')
service_shell = read(SITE/'services'/('web-design' if (SITE/'services/web-design/index.html').exists() else 'web-development')/'index.html')
solution_shell = read(SITE/'solutions'/'index.html')
inventory = []
faq_base = []
for slug,label,heading,problem,intro,scope,proof,proof_label,faqs in DATA['services']:
    route = f'/services/{slug}/'
    page = SITE / route.strip('/') / 'index.html'
    prior = SITE/PREDECESSORS[route].strip('/')/'index.html' if route in PREDECESSORS else None
    original = page if page.exists() else prior if prior and prior.exists() else None
    old = read(original) if original else service_shell
    body = re.search(r'<main\b[^>]*>(.*?)</main>',old,re.S)[1]
    # Keep the original demonstrator and capability cards. The managed commercial sections are regenerated.
    legacy = re.search(r'<!-- offer-original-start -->(.*?)<!-- offer-original-end -->',body,re.S)
    if legacy:
        retained = legacy[1]
    elif original:
        retained = re.sub(r'^.*?</section>', '', body, count=1,flags=re.S)
        retained = re.sub(r'<section\b[^>]*\bclass="[^"]*\b(?:faq|cta)\b[^"]*"[^>]*>.*?</section>', '', retained,flags=re.S)
        retained = re.sub(r'<a class="btn[^"]*" href="/contact/#quotation">.*?</a>','',retained,flags=re.S)
    else:
        retained = ''
    cta = 'Discuss your '+label.lower()+' project'
    action = contact(slug)
    faq_markup = ''.join(f'<details><summary>{escape(q)}</summary>{text(a)}</details>' for q,a in faqs)
    description = f'<section class="section"><h2>What this service solves</h2><p data-offer-description>{escape(intro)}</p></section>'
    evidence = section('See a relevant example',f'<p><a href="{proof}">{escape(proof_label)}</a>. TitanByte demonstrations illustrate capabilities. Project results depend on your scope and implementation.</p>')
    approach = section('What we agree and deliver',text(scope)+'<ol><li>Map the business requirement, users and existing systems.</li><li>Agree scope, a testable acceptance checklist and responsibilities.</li><li>Test the proposed change and establish handover and support arrangements.</li></ol>')
    commercial = section('Pricing, ownership and ongoing support',text('A written scope follows discovery. Pricing depends on the deliverables, dependencies and support agreed for your project. Confirm ownership, third-party licences, hosting and maintenance in writing before implementation.'))
    main = (f'<main id="main" class="wrap">{breadcrumb(service_parent,label)}{hero(label,heading,problem,action,cta)}'
            f'{description}{evidence}<!-- offer-original-start -->{retained}<!-- offer-original-end -->{approach}{commercial}'
            f'<section class="section faq" id="faq"><h2>Frequently asked questions</h2>{faq_markup}</section>'
            f'<section class="cta"><h2>Tell us what you need to change</h2>{button(action,cta)}</section></main>')
    description_meta = SERVICE_META[slug]
    main=main.replace('id="main"','id="main" data-revenue-service="'+slug+'"',1)
    rendered=meta(replace_main(old,main),route,label,heading,description_meta,service_parent,True)
    module='<script type="module" src="/assets/revenue-funnel.mjs"></script>\n'
    rendered=rendered.replace(module,'').replace('</head>',module+'</head>',1)
    write(page,rendered)
    inventory.append((route,'service',label,len(faqs)))
    for i,(q,a) in enumerate(faqs,1):
        faq_base.append({'id':f'{slug}-{i:02}', 'service':slug,'question':q,'alternate':q.rstrip('?'),
                         'answer':a,'source':'docs/seo/faq-research.md#'+slug,
                         'conditions':'Project-specific scope and approval apply.',
                         'reviewed':'2026-12-03','escalate':'Client-specific quotations, assurances and contract terms','url':route+'#faq'})


for slug,label,heading,problem,intro,first,second in DATA['solutions']:
    route=f'/solutions/{slug}/'
    action=contact({'online-presence':'web-design','business-automation':'business-process-automation','business-intelligence':'custom-software-development',
                    'software-product-launch':'saas-development','customer-portals':'application-development','search-visibility':'technical-seo-and-analytics'}[slug]).replace('#quick-enquiry','&source=solution#quick-enquiry')
    support={f'/services/{row[0]}/':row[1] for row in DATA['services']}
    main=(f'<main id="main" class="wrap">{breadcrumb(solution_parent,label)}{hero(label,heading,problem,action,"Discuss your requirements")}'
          f'<section class="section"><h2>What this solution changes</h2><p data-offer-description>{escape(intro)}</p></section>'
          +section('What to bring to discovery',text('Describe the current process, who is affected, the step where problems occur and how your team would recognise an improvement. A sample workflow or anonymised example can help.'))
          +section('How TitanByte approaches it',f'<ul><li><a href="{first}">{escape(support[first])}</a></li><li><a href="{second}">{escape(support[second])}</a></li><li><a href="/work/">See TitanByte’s example projects</a></li></ul>')
          +section('Scope and costs',text('The written scope records deliverables, software dependencies, ownership and support. Implementation costs depend on the actual system and the extent of the change.'))
          +f'<section class="cta"><h2>Discuss the process you want to improve</h2>{button(action,"Discuss your requirements")}</section></main>')
    write(SITE/route.strip('/')/'index.html',meta(replace_main(solution_shell,main),route,label,heading,'TitanByte helps Johannesburg businesses with '+label.lower()+'. '+problem,solution_parent,False))
    inventory.append((route,'solution',label,0))

def cards(heading, links, marker):
    return (f'<!-- {marker}-start --><section class="section"><h2>{heading}</h2><ul>'+
            ''.join(f'<li><a href="{url}">{escape(label)}</a></li>' for url,label in links)
            +f'</ul></section><!-- {marker}-end -->')

def add_cards(html, heading, links, marker):
    html=re.sub(r'<!-- '+marker+r'-start -->.*?<!-- '+marker+r'-end -->','',html,flags=re.S)
    return html.replace('</main>',cards(heading,links,marker)+'</main>',1)

update(SITE/'services/index.html',lambda html:add_cards(html,'AI and system integration',
       [('/services/ai-integration/','AI integration'),('/services/api-and-system-integration/','API and system integration')],'search-service-links'))
solution_links=[(route,label) for route,kind,label,_ in inventory if kind=='solution']
def update_solutions(html):
    for (route,_),old in zip(solution_links,['/services/web-design/','/services/business-process-automation/','/services/custom-software-development/','/services/saas-development/','/services/application-development/','/services/technical-seo-and-analytics/'],strict=True):
        html=re.sub(r'href="'+old+r'">(?=Explore)',f'href="{route}">',html,count=1)
    return add_cards(html,'Explore business solutions',solution_links,'search-solution-links')
update(SITE/'solutions/index.html',update_solutions)

location='/locations/johannesburg/'
location_title='Software and technology services for Johannesburg'
location_desc='TitanByte serves Johannesburg and Gauteng with custom software, website design, application development, integration and automation services.'
location_body=(f'<main id="main" class="wrap"><div class="breadcrumb"><a href="/">Home</a> / Johannesburg service area</div>'
    +hero('Johannesburg service area',location_title,location_desc,contact('general'),'Discuss your project')
    +section('Working with a Johannesburg business',text('For a new project, bring the business process, existing systems, preferred working hours and the people who need to approve changes. We agree meeting logistics and delivery arrangements during discovery. TitanByte serves Johannesburg, Gauteng and businesses across South Africa.'))
    +section('Choose the service you need','<ul>'+''.join(f'<li><a href="{route}">{escape(label)}</a></li>' for route,kind,label,_ in inventory if kind=='service')+'</ul>')
    +section('Plan a handover that works locally',text('Decide who owns hosting, vendor accounts and support requests. Capture dependencies and recovery steps, including how staff continue critical work when an external system is unavailable.'))
    +'</main>')
write(SITE/location.strip('/')/'index.html',meta(replace_main(solution_shell,location_body),location,'Johannesburg service area',location_title,location_desc,None,False))
update(SITE/'about/index.html', lambda html:add_cards(html,'Company and service coverage',
       [(location,'Johannesburg, Gauteng and South Africa'),('/services/','Commercial services'),('/products/','Software concepts'),('/tools/','Available tools'),('/contact/','Official contact')],'search-company-links'))

guide='/resources/automation-readiness/'
guide_title='Business automation readiness checklist'
guide_desc='Identify repeated work, approval needs and data dependencies before commissioning a business automation project.'
guide_body=(f'<main id="main" class="wrap">{breadcrumb(("Resources","/resources/"),guide_title)}'
    f'<section class="pagehero"><h1>{guide_title}</h1>{text(guide_desc)}</section>'
    +section('Prepare your first workflow','<ol><li>Choose a repeated process with a clear beginning and outcome.</li><li>Record its owner, frequency and common exceptions.</li><li>Identify the source of truth and document who may access its data.</li><li>Mark where staff must approve, stop or reverse an action.</li><li>Capture current delays and errors so you can assess a pilot.</li><li>Decide how the team will review failures and take over manually.</li></ol>')
    +section('Discuss what to automate','<p><a href="/services/business-process-automation/">Review TitanByte business process automation</a>.</p>')+'</main>')
write(SITE/guide.strip('/')/'index.html',meta(replace_main(solution_shell,guide_body),guide,guide_title,guide_title,guide_desc,('Resources','/resources/'),False))
update(SITE/'resources/index.html',lambda html:add_cards(html,'Automation planning resource',[(guide,guide_title)],'search-resource-links'))

def update_home(html):
    html=re.sub(r'<h1 id="hero-title">.*?</h1>',
        '<h1 id="hero-title"><span class="hero-title-line">Software development</span> <span class="hero-title-line">for Johannesburg</span> <span class="hero-title-line">and South Africa</span></h1>',
        html,count=1,flags=re.S)
    html=re.sub(r'<p class="lead">.*?</p>',
        '<p class="lead">TitanByte builds custom software, websites and business automation for teams in Johannesburg, Gauteng and across South Africa.</p>',
        html,count=1,flags=re.S)
    entity={'@context':'https://schema.org','@graph':[
        {'@type':'Organization','@id':ORG,'name':'TitanByte','url':DOMAIN+'/',
         'logo':DOMAIN+'/assets/logo-primary-light.svg','description':'South African software development and technology company serving Johannesburg, Gauteng and South Africa.',
         'contactPoint':{'@type':'ContactPoint','contactType':'business enquiries','url':DOMAIN+'/contact/'},
         'areaServed':[{'@type':typ,'name':name} for typ,name in [('City','Johannesburg'),('AdministrativeArea','Gauteng'),('Country','South Africa')]]},
        {'@type':'WebSite','@id':DOMAIN+'/#website','url':DOMAIN+'/','name':'TitanByte','publisher':{'@id':ORG}}]}
    html=re.sub(r'<script type="application/ld\+json">.*?</script>',
                lambda _:'<script type="application/ld+json">'+json.dumps(entity)+'</script>',html,count=1,flags=re.S)
    html=share_tags(html)
    return add_cards(html,'Where we work',[(location,'Technology services for Johannesburg')],'search-home-links')
update(SITE/'index.html',update_home)

# Read checked-in canonical route declarations and indexing decisions. Dynamic public routes are explicit.
candidates={}
for page in SITE.rglob('*.html'):
    html=read(page)
    canonical=re.search(r'<link rel="canonical" href="([^"]+)">',html)
    if not canonical or re.search(r'<meta name="robots" content="[^"]*noindex',html,re.I):
        continue
    url=canonical[1]
    route='/' if page.parent==SITE and page.name=='index.html' else '/'+page.parent.relative_to(SITE).as_posix()+'/'
    if route not in REDIRECTS and url==DOMAIN+route and not re.match(r'^/(account|admin|api)(?:/|$)',route):
        candidates[url]=None
candidates[DOMAIN+'/meet/']=None
ns='http://www.sitemaps.org/schemas/sitemap/0.9'
ET.register_namespace('',ns)
xml=ET.Element('{'+ns+'}urlset')
for url in sorted(candidates):
    ET.SubElement(ET.SubElement(xml,'{'+ns+'}url'),'{'+ns+'}loc').text=url
ET.indent(xml,space='  ')
(SITE/'sitemap.xml').write_bytes(ET.tostring(xml,encoding='utf-8',xml_declaration=True)+b'\n')
for source,destination in REDIRECTS.items():
    alias=SITE/source.strip('/')/'index.html'
    write(alias,'<!doctype html>\n<html lang="en-ZA"><head><meta charset="utf-8"><meta name="robots" content="noindex, follow">'
          '<title>Page moved | TitanByte</title><link rel="canonical" href="'+DOMAIN+destination+'"></head>'
          '<body><main><h1>Page moved</h1><p><a href="'+destination+'">Open the current TitanByte page</a></p></main></body></html>\n')
# Existing marketing pages share navigation. Repoint their links to the canonical routes.
for page in SITE.rglob('*.html'):
    current=read(page)
    updated=current
    for source,destination in REDIRECTS.items():
        updated=re.sub(r'(?<=href=")'+re.escape(source)+r'(?=["?#])',destination,updated)
    if updated!=current: write(page,updated)
write(SITE/'robots.txt','User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /admin/\nDisallow: /account/\nSitemap: '+DOMAIN+'/sitemap.xml\n')
write(DOCS/'faq-knowledge.json',json.dumps(faq_base,indent=2,ensure_ascii=False)+'\n')
with (DOCS/'service-page-inventory.csv').open('w',encoding='utf8',newline='') as handle:
    report=csv.writer(handle)
    report.writerow(['route','category','primary_intent','faq_count'])
    report.writerows(inventory)
