import { createHash } from 'node:crypto';
import { deliveryConfig } from './automation.mjs';
import { enquiryChoices, enquiryMailbox } from '../site/assets/enquiry-choices.mjs';

const fields = { Name:100, Email:254, Phone:32, Business:150, Requirements:1500 };
const choices = { Service:enquiryChoices.services, Goal:enquiryChoices.goals, Budget:enquiryChoices.budgets };
const emailFormat = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const phoneFormat = /^\+?[0-9 ()-]*[0-9][0-9 ()-]*$/;
const keyFormat = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const ttl = 10 * 60_000;

export function installEnquiries(app, {mailConfig=deliveryConfig, send=fetch}={}) {
  const budgets = new Map();
  const submissions = new Map();
  app.post('/api/enquiries', async (req,res) => {
    const payload = req.body;
    const config = process.env.REVENUE_MODE==='sandbox' ? null : mailConfig();
    if(!config) return res.status(503).json({code:'unconfigured',error:'Online delivery is unavailable. You can send this brief from your email app.'});
    if(!payload||typeof payload.key!=='string'||!keyFormat.test(payload.key)) return res.status(400).json({error:'Refresh the form and try again.'});
    const details = {};
    for(const [field,allowed] of Object.entries(choices)){
      if(typeof payload[field]!=='string'||!Object.hasOwn(allowed,payload[field]))
        return res.status(400).json({error:'Choose a service, goal and estimated budget.'});
      details[field]=allowed[payload[field]];
    }
    for(const [field,limit] of Object.entries(fields)){
      if(payload[field]!=null&&(typeof payload[field]!=='string'||payload[field].length>limit))
        return res.status(400).json({error:'Check the length of your enquiry fields.'});
      details[field]=payload[field]?.trim()||'';
    }
    if(!details.Name||!(details.Email||details.Phone)||details.Email&&!emailFormat.test(details.Email)||
       details.Phone&&(!phoneFormat.test(details.Phone)||details.Phone.replace(/\D/g,'').length<7))
      return res.status(400).json({error:'Enter your name and a valid email address or phone number.'});

    const text = Object.entries(details).filter(([,value])=>value).map(([label,value])=>label+': '+value).join('\n\n');
    const digest = createHash('sha256').update(text).digest('hex');
    const now = Date.now();
    for(const [id,entry] of submissions) if(entry.expires<=now) submissions.delete(id);
    for(const [ip,entry] of budgets) if(entry.expires<=now) budgets.delete(ip);
    let entry = submissions.get(payload.key);
    if(entry && entry.digest!==digest) return res.status(409).json({error:'The enquiry changed. Please retry with the updated details.'});
    if(!entry){
      const bucket = budgets.get(req.ip)||{count:0,expires:now+ttl};
      if(bucket.count>=6||!budgets.has(req.ip)&&budgets.size>=1500||submissions.size>=3000)
        return res.status(429).json({error:'Too many recent enquiries. Try again in a few minutes.'});
      bucket.count++;
      budgets.set(req.ip,bucket);
      entry = {digest,expires:now+ttl,result:forward(config,payload.key,text)};
      submissions.set(payload.key,entry);
    }

    if(await entry.result) return res.status(202).json({accepted:true});
    if(submissions.get(payload.key)===entry) submissions.delete(payload.key);
    res.status(502).json({code:'delivery',error:'We could not confirm delivery. Retry or open a filled email draft.'});
  });

  async function forward(config,key,text) {
    try {
      const response = await send(config.url, {
        method:'POST',redirect:'error',signal:AbortSignal.timeout(10_000),
        headers:{Authorization:'Bearer '+config.token,'Content-Type':'application/json','Idempotency-Key':'titanbyte-enquiry-'+key},
        body:JSON.stringify({from:config.from,to:enquiryMailbox,subject:'TitanByte project enquiry',text})
      });
      if(response.body) void response.body.cancel().catch(()=>{});
      return response.ok;
    } catch { return false; }
  }
}
