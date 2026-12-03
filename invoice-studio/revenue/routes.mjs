import { createHmac, timingSafeEqual } from 'node:crypto';
import { transact } from '../plans.mjs';
import { createRevenue, eventTypes, faqReply, localDay, services, workflows } from './engine.mjs';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const humanEvent=new Set([...eventTypes].filter(type=>!['lead.submitted','pipeline.weekly'].includes(type)));
const publicEvents=new Set(['service_page_view','primary_cta_click','lead_form_start','lead_form_submit']);
const refPattern=/^[\w.-]{1,100}$/;
function uniqueStatus(db) {
  return db.prepare("SELECT workflow,status,count(*) AS total FROM revenue_jobs GROUP BY workflow,status").all();
}

export function installRevenue(app,db,account,express) {
  const mode=process.env.REVENUE_MODE||'disabled';
  if(!['disabled','sandbox','production'].includes(mode)) throw Error('Invalid revenue mode.');
  // No production provider is configured in this build. The live mode remains locked.
  const engine=createRevenue(db,{mode});
  const staff=new Set((process.env.REVENUE_ADMIN_USERS||'').split(',').map(name=>name.trim().toLowerCase()).filter(Boolean));
  const auth=(req,res,next)=>{
    res.set({'Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow'});
    const user=account(req);
    if(!user||!staff.has(user.username)) return res.sendStatus(404);
    req.revenueActor=user.username;
    next();
  };
  const budgets=new Map();
  const rate=(req,res,next)=>{
    const now=Date.now();
    for(const [ip,entry] of budgets) if(entry.expires<=now) budgets.delete(ip);
    const entry=budgets.get(req.ip)||{count:0,expires:now+60_000};
    if(entry.count>=25||!budgets.has(req.ip)&&budgets.size>=1000) return res.status(429).json({error:'Try again later.'});
    entry.count++;
    budgets.set(req.ip,entry);
    next();
  };
  const jsonError=(res,error)=>res.status(400).json({error});
  function applyEvent(body,namespace) {
    const {key,type,subject,contactId,data}=body||{};
    if(!refPattern.test(key||'')||!refPattern.test(subject||'')||!humanEvent.has(type)||
       !Number.isSafeInteger(contactId)||contactId<=0||data&&typeof data!=='object')
      throw Error('Invalid event.');
    if(!db.prepare('SELECT 1 FROM revenue_contacts WHERE id=?').get(contactId)) throw Error('Contact unavailable.');
    const permitted={};
    if(typeof data?.opportunity==='string'&&refPattern.test(data.opportunity)){
      if(!db.prepare('SELECT 1 FROM revenue_leads WHERE id=? AND contact_id=?').get(data.opportunity,contactId)) throw Error('Opportunity unavailable.');
      permitted.opportunity=data.opportunity;
    }
    if(typeof data?.anchor==='number') permitted.anchor=data.anchor;
    if(data?.permission===true) permitted.permission=true;
    if(data?.verified===true) permitted.verified=true;
    if(typeof data?.notes==='string') permitted.notes=data.notes.slice(0,1500);
    if(typeof data?.question==='string') permitted.question=data.question.slice(0,300);
    if(services.has(data?.service)) permitted.service=data.service;
    return engine.event({key:namespace+':'+key,type,subject,contactId,data:permitted});
  }

  app.get('/api/revenue/status',(_req,res)=>res.json({sandbox:mode==='sandbox'}));
  app.post('/api/revenue/enquiry',rate,(req,res)=>{
    if(mode!=='sandbox') return res.status(503).json({error:'Online intake is unavailable. Use the contact page to reach TitanByte.'});
    try { res.status(201).json({reference:engine.submit(req.body||{}),mode}); }
    catch(error) { jsonError(res,error.message.startsWith('Use a synthetic')?error.message:'Check the enquiry fields and try again.'); }
  });
  app.post('/api/revenue/faq',rate,(req,res)=>{
    const answer=faqReply(req.body?.service,req.body?.question);
    res.json(answer?{answer:answer.answer,url:answer.url}:{handover:'/contact/#quotation'});
  });
  app.post('/api/revenue/funnel',rate,(req,res)=>{
    const {service,event,allowMeasurement,key}=req.body||{};
    if(mode!=='sandbox'||allowMeasurement!==true||!services.has(service)||!publicEvents.has(event)||!refPattern.test(key||''))
      return res.sendStatus(204);
    const day=localDay(Date.now());
    transact(db,()=>{
      db.prepare('DELETE FROM revenue_funnel_receipts WHERE day<?').run(day);
      const unique=db.prepare('INSERT INTO revenue_funnel_receipts(day,service,event,event_key) VALUES(?,?,?,?) ON CONFLICT DO NOTHING')
        .run(day,service,event,key);
      if(unique.changes) db.prepare(`INSERT INTO revenue_funnel VALUES(?,?,?,1)
        ON CONFLICT(day,service,event) DO UPDATE SET total=total+1`).run(day,service,event);
    });
    res.sendStatus(204);
  });
  app.post('/api/revenue/webhook',rate,(req,res)=>{
    const secret=process.env.REVENUE_WEBHOOK_SECRET;
    if(mode!=='sandbox'||!secret||secret.length<32) return res.sendStatus(404);
    const stamp=req.get('X-TitanByte-Timestamp'),signature=req.get('X-TitanByte-Signature');
    if(!/^\d{13}$/.test(stamp||'')||Math.abs(Date.now()-Number(stamp))>300_000||!/^[a-f0-9]{64}$/.test(signature||'')||!Buffer.isBuffer(req.revenueRaw))
      return res.sendStatus(401);
    const expected=createHmac('sha256',secret).update(stamp+'.').update(req.revenueRaw).digest();
    if(!timingSafeEqual(expected,Buffer.from(signature,'hex'))) return res.sendStatus(401);
    try { const id=applyEvent(req.body,'signed'); res.status(id?202:200).json({accepted:Boolean(id)}); }
    catch { jsonError(res,'Invalid event.'); }
  });
  const controls=express.Router();
  controls.use(auth);
  controls.get('/overview',(_req,res)=>res.json({
    mode,status:uniqueStatus(db),report:engine.report(Date.now()), emergency:engine.setting('emergency','off'),
    funnel:db.prepare("SELECT * FROM revenue_funnel ORDER BY day DESC LIMIT 200").all(),
    workflows:workflows.map(item=>({...item,enabled:engine.setting('workflow:'+item.id,'on')==='on'}))
  }));
  controls.get('/contacts/:id/timeline',(req,res)=>res.json({events:db.prepare(
    'SELECT id,type,subject,happened_at,data FROM revenue_events WHERE contact_id=? ORDER BY id DESC LIMIT 100'
  ).all(Number(req.params.id))}));
  controls.post('/controls',(req,res)=>{
    try { engine.set(req.body?.key,req.body?.value,req.revenueActor); res.json({updated:true}); }
    catch { jsonError(res,'Invalid control.'); }
  });
  controls.post('/event',(req,res)=>{
    if(mode!=='sandbox') return res.sendStatus(409);
    try { const id=applyEvent(req.body,'operator'); res.status(id?202:200).json({accepted:Boolean(id)}); }
    catch { jsonError(res,'Invalid event.'); }
  });
  controls.post('/preferences',(req,res)=>{
    if(mode!=='sandbox') return res.sendStatus(409);
    const {contactId,allowed}=req.body||{};
    if(!Number.isSafeInteger(contactId)||typeof allowed!=='boolean') return jsonError(res,'Invalid preference.');
    try { engine.preferences(contactId,allowed,req.revenueActor); res.json({updated:true}); }
    catch { jsonError(res,'Contact unavailable.'); }
  });
  controls.post('/recover',(req,res)=>res.json({recovered:engine.recover(Number(req.body?.id),req.revenueActor)}));
  app.use('/api/revenue/admin',controls);
  app.get('/admin/revenue/',auth,(_req,res)=>{
    const contacts=db.prepare(`SELECT c.id,c.email,c.suppressed,coalesce(s.score,0) AS score,
      count(DISTINCT l.id) AS leads FROM revenue_contacts c LEFT JOIN revenue_scores s ON s.contact_id=c.id
      LEFT JOIN revenue_leads l ON l.contact_id=c.id GROUP BY c.id ORDER BY c.id DESC LIMIT 100`).all();
    const queue=db.prepare(`SELECT id,workflow,status,due_at,attempts FROM revenue_jobs ORDER BY id DESC LIMIT 75`).all();
    const history=db.prepare(`SELECT at,action,reference,actor FROM revenue_audit ORDER BY id DESC LIMIT 40`).all();
    const table=(head,rows)=>'<table><thead><tr>'+head.map(value=>'<th scope="col">'+esc(value)+'</th>').join('')+
      '</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(value=>'<td>'+esc(value)+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
    res.type('html').send(`<!doctype html><html lang="en-ZA"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>TitanByte revenue operations</title><link rel="stylesheet" href="/assets/style.css"></head>
      <body><main class="wrap"><section class="pagehero"><h1>Revenue operations</h1><p>${esc(mode)} mode · Emergency stop ${esc(engine.setting('emergency','off'))}</p></section>
      <section class="feature"><h2>Automation controls</h2><form id="revenue-control"><label>Control <select name="key"><option value="emergency">Emergency stop</option>${workflows.map(w=>`<option value="workflow:${w.id}">${esc(w.id+' '+w.name)}</option>`).join('')}</select></label>
      <label>Setting <select name="value"><option value="on">On</option><option value="off">Off</option></select></label><button class="btn" type="submit">Update</button><p role="status"></p></form>
      <p><a href="/api/revenue/admin/overview">Workflow and reporting data</a></p></section>
      <section class="section"><h2>Contacts</h2>${table(['ID','Contact','Suppressed','Score','Leads'],contacts.map(Object.values))}</section>
      <section class="section"><h2>Opportunity queue</h2>${table(['Service','Stage','Owner'],db.prepare('SELECT l.service,o.stage,o.owner FROM revenue_opportunities o JOIN revenue_leads l ON l.id=o.lead_id ORDER BY o.updated_at DESC LIMIT 75').all().map(Object.values))}</section>
      <section class="section"><h2>Jobs</h2>${table(['ID','Workflow','State','Due','Attempts'],queue.map(row=>[row.id,row.workflow,row.status,new Date(row.due_at).toISOString(),row.attempts]))}</section>
      <section class="section"><h2>Audit history</h2>${table(['Time','Action','Reference','Actor'],history.map(row=>[new Date(row.at).toISOString(),row.action,row.reference,row.actor]))}</section></main>
      <script type="module" src="/assets/revenue-admin.mjs"></script></body></html>`);
  });
  if(mode==='sandbox'){
    const run=()=>{try {engine.tick();} catch {console.error('Revenue worker could not process its queue.');}};
    const timer=setInterval(run,5000);
    timer.unref();
  }
  return engine;
}
