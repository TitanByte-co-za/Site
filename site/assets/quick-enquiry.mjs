import { measurementAllowed, setMeasurement, track } from './revenue-funnel.mjs';

const form=document.querySelector('#quick-enquiry-form');
const fallback=document.querySelector('#quick-enquiry-fallback');
const params=new URLSearchParams(location.search);
let reference=crypto.randomUUID?.();
const service=params.get('service')||'general';
const measure=document.querySelector('#sandbox-measurement');
measure.checked=measurementAllowed();
measure.addEventListener('change',()=>setMeasurement(measure.checked));
form.addEventListener('focusin',event=>{
  if(event.target!==measure) void track(service,'lead_form_start');
});
const button=form.querySelector('button');
const status=form.querySelector('[role=status]');
try {
  const response=await fetch('/api/revenue/status',{cache:'no-store'});
  if(response.ok&&(await response.json()).sandbox&&reference) form.hidden=false;
} catch {}
form.addEventListener('submit',async event=>{
  event.preventDefault();
  button.disabled=true;
  try {
    const data=Object.fromEntries(new FormData(form));
    const response=await fetch('/api/revenue/enquiry',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({...data,service,source:params.get('source')==='solution'?'solution':params.get('service')?'service':'contact',key:reference})
    });
    const result=await response.json();
    if(!response.ok) throw Error(result.error);
    status.textContent='Sandbox enquiry recorded. Reference '+result.reference+'. No email was sent.';
    void track(service,'lead_form_submit',reference);
    reference=crypto.randomUUID();
    form.reset();
    measure.checked=measurementAllowed();
  } catch(error) {
    status.textContent=error.message||'Use the project enquiry form to contact TitanByte.';
    fallback.hidden=false;
  } finally { button.disabled=false; }
});
