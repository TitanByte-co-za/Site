import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import express from 'express';
import { installEnquiries } from './enquiries.mjs';

const base = {Service:'web-design',Goal:'build',Budget:'undecided',Name:'Synthetic Customer',
  Email:'test@example.test',key:'29ada25d-cdfb-401c-87d2-6d07887db26b'};

async function fixture(t, mailConfig, send) {
  const app=express();
  app.use(express.json());
  installEnquiries(app,{mailConfig,send});
  const server=app.listen(0,'127.0.0.1');
  t.after(()=>server.close());
  await once(server,'listening');
  const url='http://127.0.0.1:'+server.address().port+'/api/enquiries';
  return data=>fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
}
test('enquiries validate inputs, use the fixed destination and avoid duplicate delivery',async t=>{
  const config=()=>({url:'https://mail.example.test',token:'fixture',from:'mailer@example.test'});
  const sent=[];
  const post=await fixture(t,config,async(url,request)=>{
    sent.push({url,...request,body:JSON.parse(request.body)});
    return new Response(null,{status:204});
  });
  assert.equal((await post({...base,Email:'',Phone:'012'})).status,400);
  assert.equal((await post({...base,Budget:'invented'})).status,400);
  const [one,two]=await Promise.all([post({...base,to:'untrusted@example.test'}),post(base)]);
  assert.equal(one.status,202);
  assert.equal(two.status,202);
  assert.equal((await two.json()).accepted,true);
  assert.equal(sent.length,1);
  assert.equal(sent[0].body.to,'enquiries@titanbyte.co.za');
  assert.match(sent[0].body.text,/Service: Web development/);
  assert.equal(sent[0].headers['Idempotency-Key'],'titanbyte-enquiry-'+base.key);
  assert.equal((await post({...base,Name:'Different'})).status,409);
  assert.equal((await post({...base,key:crypto.randomUUID(),Email:'',Phone:'+27 82 555 0123'})).status,202);
});
test('missing adapter and failed delivery never return an accepted receipt',async t=>{
  const unconfigured=await fixture(t,()=>null,()=>assert.fail('Unexpected outbound mail'));
  assert.equal((await unconfigured(base)).status,503);
  let attempts=0;
  const post=await fixture(t,()=>({url:'https://mail.example.test',token:'fixture',from:'mailer@example.test'}),
    async()=>new Response(null,{status:++attempts===1?503:204}));
  const rejected=await post(base);
  assert.equal(rejected.status,502);
  assert.equal((await rejected.json()).accepted,undefined);
  assert.equal((await post(base)).status,202);
});
