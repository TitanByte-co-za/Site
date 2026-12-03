import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { transact } from '../plans.mjs';

export const workflows = JSON.parse(readFileSync(new URL('./workflows.json',import.meta.url),'utf8'));
const faq = JSON.parse(readFileSync(new URL('../../docs/seo/faq-knowledge.json',import.meta.url),'utf8'));
export const services = new Set(['general', ...faq.map(item => item.service)]);
const workflowIndex = new Map(workflows.map(item => [item.id,item]));
const minute = 60_000;
const day = 1440*minute;
const controls = {
  '07':['contact.replied','meeting.booked','opportunity.closed','marketing.withdrawn'],
  '08':['meeting.booked','booking.cancelled','opportunity.closed'],
  '09':['meeting.cancelled','meeting.booked'],
  '10':['meeting.booked','meeting.cancelled'],
  '12':['lead.submitted','enquiry.cancelled'],
  '13':['payment.confirmed','checkout.cancelled','checkout.expired'],
  '14':['proposal.accepted','proposal.declined','proposal.expired','opportunity.closed'],
  '15':['payment.confirmed','invoice.cancelled','invoice.disputed'],
  '16':['onboarding.cancelled'],
  '23':['contact.replied','opportunity.created']
};
export const eventTypes = new Set([...workflows.flatMap(item=>item.on), ...Object.values(controls).flat(),
  'lead.acknowledged','proposal.accepted','deal.won','deal.lost','customer.onboarded','meeting.attended','payment.confirmed',
  'lead.contacted','opportunity.negotiating','customer.active','customer.retention','lead.disqualified','lead.deferred','lead.unresponsive','marketing.withdrawn','opportunity.archived']);
const explicitPermission = new Set(['11','12','19','20']);
const boundedAnchors = new Set(['09','15']);
const commercial = new Set(['13','14','15','16']);
export const scoreDefaults = {'lead.submitted':25,'contact.replied':15,'meeting.booked':25,'opportunity.intent':20,'lead.qualified':15};
const stage = {
  'lead.contacted':'contacted','lead.qualified':'qualified','meeting.booked':'booked','meeting.attended':'discovery-complete',
  'proposal.sent':'proposal','proposal.accepted':'accepted','opportunity.negotiating':'negotiation','deal.won':'won',
  'onboarding.approved':'onboarding','customer.onboarded':'active','customer.active':'active','customer.retention':'retention',
  'deal.lost':'lost','opportunity.closed':'closed','lead.disqualified':'disqualified','lead.deferred':'deferred',
  'lead.unresponsive':'unresponsive','marketing.withdrawn':'opted-out','opportunity.archived':'archived'
};
const stageOrder=['new','contacted','qualified','booked','discovery-complete','proposal','negotiation','accepted','won','onboarding','active','retention'];
const finalStages=new Set(['lost','closed','disqualified','opted-out','archived']);
function canMove(current,next) {
  if(current===next||current==='archived') return false;
  if(next==='archived') return true;
  if(finalStages.has(current)) return false;
  if(finalStages.has(next)) return !['won','onboarding','active','retention'].includes(current)||next==='closed';
  if(['deferred','unresponsive'].includes(next)) return !['won','onboarding','active','retention'].includes(current);
  return stageOrder.indexOf(next)>stageOrder.indexOf(current);
}
const dayFormat=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Johannesburg',year:'numeric',month:'2-digit',day:'2-digit'});
export const localDay=at=>dayFormat.format(new Date(at));
const safeText=(value,max)=>typeof value==='string'?value.trim().slice(0,max):'';
const syntheticEmail=/^[a-z0-9.!#$%&'*+\/=?^_{|}~-]{1,64}@example\.test$/i;
const faqNormal=text=>text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
export function faqReply(service,question) {
  if (!services.has(service) || typeof question!=='string' || question.length>300 || !question.trim()) return null;
  return faq.find(item=>item.service===service &&
    [item.question,item.alternate].some(q=>faqNormal(q)===faqNormal(question))) || null;
}

export function createRevenue(db,{mode='disabled',clock=Date.now,failJob=()=>false}={}) {
  const audit=(action,reference,actor='worker')=>db.prepare('INSERT INTO revenue_audit(at,action,reference,actor) VALUES(?,?,?,?)').run(clock(),action,String(reference),actor);
  const setting=(key,fallback)=>db.prepare('SELECT value FROM revenue_settings WHERE key=?').get(key)?.value ?? fallback;
  const enabled=id=>setting('workflow:'+id,'on')==='on';
  const stopped=()=>setting('emergency','off')==='on';
  const active=()=>mode==='sandbox'&&!stopped();
  const weight=type=>Number(setting('score:'+type,scoreDefaults[type]||0));
  function set(key,value,actor) {
    const binary=key==='emergency'||key.startsWith('workflow:')&&workflowIndex.has(key.slice(9));
    const weightSetting=key.startsWith('score:')&&Object.hasOwn(scoreDefaults,key.slice(6));
    if (!(binary&&['on','off'].includes(value) || weightSetting&&/^(?:[0-9]|[1-4]\d|50)$/.test(value)))
      throw Error('Invalid setting.');
    transact(db,()=>{
      db.prepare('INSERT INTO revenue_settings VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key,value);
      audit('setting:'+key,value,actor);
    });
  }
  function record(event) {
    if(!eventTypes.has(event.type)||!event.key||!event.subject) throw Error('Invalid event.');
    const {key,type,subject,contactId=null,data={},at=clock()}=event;
    const insert=db.prepare('INSERT INTO revenue_events(key,type,contact_id,subject,happened_at,data) VALUES(?,?,?,?,?,?) ON CONFLICT(key) DO NOTHING')
      .run(key,type,contactId,subject,at,JSON.stringify(data));
    if(!insert.changes) return null;
    const id=Number(insert.lastInsertRowid);
    audit('event:'+type,id,'intake');
    if(stage[type]&&contactId) {
      const opportunity=data.opportunity||subject;
      const current=db.prepare('SELECT o.stage FROM revenue_opportunities o JOIN revenue_leads l ON l.id=o.lead_id WHERE l.id=? AND l.contact_id=?').get(opportunity,contactId);
      if(current&&canMove(current.stage,stage[type]))
        db.prepare('UPDATE revenue_opportunities SET stage=?,updated_at=? WHERE lead_id=?').run(stage[type],at,opportunity);
    }
    for(const workflow of workflows.filter(entry=>entry.on.includes(type))) {
      if(!enabled(workflow.id)) continue;
      const anchor=boundedAnchors.has(workflow.id)?Number(data.anchor):at;
      if(!Number.isSafeInteger(anchor)||anchor<at||anchor>at+366*day) continue;
      for(const [step,wait] of workflow.minutes.entries()) {
        const due=anchor+wait*minute;
        if(due>=at) db.prepare('INSERT INTO revenue_jobs(event_id,workflow,step,due_at) VALUES(?,?,?,?)').run(id,workflow.id,step,due);
      }
    }
    return id;
  }
  function submit(input) {
    if(mode!=='sandbox') throw Error('Website lead capture is currently unavailable.');
    const email=safeText(input.email,255).toLowerCase();
    const requirement=safeText(input.requirement,1500);
    if(!syntheticEmail.test(email)||requirement.length<10||!services.has(input.service)) throw Error('Use a synthetic @example.test address and describe the test project.');
    const key='enquiry:'+safeText(input.key,100);
    if(!/^enquiry:[a-zA-Z0-9-]{12,100}$/.test(key)) throw Error('Refresh the form and try again.');
    return transact(db,()=>{
      const existing=db.prepare('SELECT e.subject,c.email FROM revenue_events e JOIN revenue_contacts c ON c.id=e.contact_id WHERE e.key=?').get(key);
      if(existing) {
        if(existing.email!==email) throw Error('Refresh the form and try again.');
        return existing.subject;
      }
      const at=clock();
      const user=db.prepare('INSERT INTO revenue_contacts(email,created_at) VALUES(?,?) ON CONFLICT(email) DO UPDATE SET email=excluded.email RETURNING id').get(email,at);
      const lead=randomUUID();
      const source=['service','solution','contact','resource'].includes(input.source)?input.source:'contact';
      db.prepare('INSERT INTO revenue_leads VALUES(?,?,?,?,?,?)').run(lead,user.id,input.service,requirement,source,at);
      record({key,type:'lead.submitted',subject:lead,contactId:user.id,at,data:{service:input.service}});
      return lead;
    });
  }
  function preferences(contactId,allowed,actor) {
    return transact(db,()=>{
      const result=db.prepare('UPDATE revenue_contacts SET promotion_allowed=?,suppressed=? WHERE id=?').run(+allowed,+!allowed,contactId);
      if(!result.changes) throw Error('No matching contact.');
      db.prepare('INSERT INTO revenue_preferences(contact_id,at,allowed,source,notice_version) VALUES(?,?,?,?,?)')
        .run(contactId,clock(),+allowed,actor,'TB-LEG-002/1.0');
      audit(allowed?'promotions:granted':'promotions:withdrawn',contactId,actor);
      if(!allowed) db.prepare("UPDATE revenue_jobs SET status='cancelled',result='suppressed' WHERE status='pending' AND workflow IN ('07','13','21','22','23','24') AND event_id IN (SELECT id FROM revenue_events WHERE contact_id=?)").run(contactId);
    });
  }

  function cancelled(job,workflow,data) {
    if(!enabled(workflow.id)) return 'workflow-disabled';
    const user=job.contact_id===null?null:db.prepare('SELECT promotion_allowed,suppressed,email FROM revenue_contacts WHERE id=?').get(job.contact_id);
    if(workflow.purpose!=='internal'&&!user) return 'no-recipient';
    if(workflow.purpose==='promotion'&&(!user.promotion_allowed||user.suppressed)) return 'no-permission';
    if(explicitPermission.has(workflow.id)&&data.permission!==true) return 'no-permission';
    if(commercial.has(workflow.id)&&data.verified!==true) return 'missing-commercial-evidence';
    if(controls[workflow.id]?.some(type=>db.prepare(`SELECT 1 FROM revenue_events WHERE type=? AND contact_id=? AND id>?
        AND (subject=? OR type IN ('contact.replied','marketing.withdrawn'))`).get(type,job.contact_id,job.event_id,job.subject)))
      return 'superseded';
    if(workflow.id==='09'&&clock()>=data.anchor) return 'meeting-passed';
    return null;
  }
  function score(contactId,at) {
    const signals=db.prepare('SELECT type,max(happened_at) AS last FROM revenue_events WHERE contact_id=? GROUP BY type').all(contactId);
    const value=Math.min(100,Math.round(signals.reduce((sum,event)=>sum+weight(event.type)*Math.max(0,1-(at-event.last)/(60*day)),0)));
    db.prepare('INSERT INTO revenue_scores VALUES(?,?,?) ON CONFLICT(contact_id) DO UPDATE SET score=excluded.score,updated_at=excluded.updated_at').run(contactId,value,at);
    return {score:value,classification:value<30?'cold':value<60?'warm':'hot'};
  }
  function report(at) {
    const since=at-7*day;
    const stages=db.prepare(`SELECT type,count(DISTINCT subject) AS total FROM revenue_events WHERE happened_at>=? AND happened_at<=?
      AND type IN ('lead.submitted','lead.qualified','meeting.booked','meeting.attended','proposal.sent','proposal.accepted','deal.won','deal.lost','payment.confirmed') GROUP BY type`).all(since,at);
    const cohort=db.prepare(`SELECT e.type,count(DISTINCT l.id) AS total FROM revenue_events e JOIN revenue_leads l
      ON l.id=coalesce(json_extract(e.data,'$.opportunity'),e.subject) AND l.contact_id=e.contact_id WHERE l.received_at>=? AND e.happened_at<=? GROUP BY e.type`).all(since,at);
    const stagesOrdered=['lead.submitted','lead.qualified','meeting.booked','meeting.attended','proposal.sent','proposal.accepted','deal.won'];
    const losses=stagesOrdered.slice(1).map((next,i)=>{
      const previous=stagesOrdered[i];
      const baseline=cohort.find(row=>row.type===previous)?.total||0;
      const advanced=db.prepare(`SELECT count(*) AS n FROM revenue_leads l WHERE l.received_at BETWEEN ? AND ?
        AND EXISTS (SELECT 1 FROM revenue_events first JOIN revenue_events second ON second.contact_id=first.contact_id
          WHERE first.contact_id=l.contact_id
            AND first.type=? AND second.type=? AND second.happened_at BETWEEN first.happened_at AND ?
            AND coalesce(json_extract(first.data,'$.opportunity'),first.subject)=l.id
            AND coalesce(json_extract(second.data,'$.opportunity'),second.subject)=l.id)`).get(since,at,previous,next,at).n;
      return {previous,next,eligible:baseline,advanced,conversion:baseline?advanced/baseline:null,lost:Math.max(0,baseline-advanced)};
    }).sort((a,b)=>b.lost-a.lost);
    return {from:new Date(since).toISOString(),until:new Date(at).toISOString(),stages,cohort,losses,
      bySource:db.prepare('SELECT source,count(*) AS total FROM revenue_leads WHERE received_at>=? AND received_at<=? GROUP BY source').all(since,at),
      failed:db.prepare("SELECT count(*) AS n FROM revenue_jobs WHERE status='dead' AND due_at>=?").get(since).n,
      amounts:"Unverified in sandbox"};
  }
  function execute(job,workflow,data,at) {
    if(failJob(job)) throw Error('sandbox simulated failure');
    switch(workflow.action) {
      case 'score': return score(job.contact_id,at);
      case 'enrich': return {service:data.service||'general',provenance:'self-declared enquiry',confidence:'declared'};
      case 'opportunity': {
        db.prepare("INSERT INTO revenue_opportunities VALUES(?,'new','triage',?) ON CONFLICT(lead_id) DO NOTHING").run(job.subject,at);
        record({key:'opportunity:'+job.subject,type:'opportunity.created',subject:job.subject,contactId:job.contact_id,at});
        return {stage:'new',owner:'triage'};
      }
      case 'summary': return {reviewRequired:true, notes:safeText(data.notes,1500),action:'operator-review'};
      case 'faq': {
        const answer=faqReply(data.service,data.question);
        return answer?{id:answer.id,answer:answer.answer,url:answer.url}:{action:'operator-review'};
      }
      case 'deal-alert': return {action:'internal-triage',reference:job.subject};
      case 'report': return report(at);
      default:
        db.prepare('INSERT INTO revenue_outbox VALUES(?,?,?,?,?,?)').run(job.id,workflow.channel,workflow.purpose,workflow.action,'sandbox-suppressed',at);
        return {outcome:'sandbox-suppressed'};
    }
  }
  function tick() {
    if(!active()) return 0;
    const at=clock();
    const slots=new Intl.DateTimeFormat('en-ZA',{timeZone:'Africa/Johannesburg',weekday:'short',hour:'numeric',hourCycle:'h23'}).formatToParts(new Date(at));
    if(slots.some(s=>s.type==='weekday'&&s.value==='Mon')&&Number(slots.find(s=>s.type==='hour')?.value)>=8)
      transact(db,()=>record({key:'weekly:'+localDay(at),type:'pipeline.weekly',subject:'weekly:'+localDay(at),at}));
    const due=db.prepare("SELECT id FROM revenue_jobs WHERE status='pending' AND due_at<=? ORDER BY due_at,id LIMIT 50").all(at);
    for(const {id} of due) {
      try {
        transact(db,()=>{
          if(!active()) return;
          const row=db.prepare(`SELECT j.*,e.contact_id,e.subject,e.data FROM revenue_jobs j JOIN revenue_events e ON e.id=j.event_id
            WHERE j.id=? AND j.status='pending' AND j.due_at<=?`).get(id,at);
          if(!row) return;
          const workflow=workflowIndex.get(row.workflow), data=JSON.parse(row.data);
          const reason=cancelled(row,workflow,data);
          const outcome=reason?{reason}:execute(row,workflow,data,at);
          const status=reason?'cancelled':'complete';
          db.prepare('UPDATE revenue_jobs SET status=?,attempts=attempts+1,result=? WHERE id=?').run(status,JSON.stringify(outcome),id);
          audit('job:'+status,id);
        });
      } catch {
        transact(db,()=>{
          const job=db.prepare("SELECT attempts FROM revenue_jobs WHERE id=? AND status='pending'").get(id);
          if(!job) return;
          const attempts=job.attempts+1, dead=attempts>=3;
          db.prepare('UPDATE revenue_jobs SET status=?,attempts=?,due_at=?,result=? WHERE id=?')
            .run(dead?'dead':'pending',attempts,at+minute*2**attempts,dead?'operator-recovery':'retry',id);
          audit(dead?'job:dead':'job:retry',id);
        });
      }
    }
    return due.length;
  }
  function recover(job,actor) {
    return transact(db,()=>{
      const changes=db.prepare("UPDATE revenue_jobs SET status='pending',attempts=0,due_at=?,result=NULL WHERE id=? AND status='dead'").run(clock(),job).changes;
      if(changes) audit('job:recover',job,actor);
      return Boolean(changes);
    });
  }
  function event(input) {
    return transact(db,()=>record(input));
  }
  return {submit,event,preferences,tick,recover,set,setting,report,active,mode};
}
