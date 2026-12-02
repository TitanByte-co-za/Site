import { randomBytes } from 'node:crypto';
import { transact } from './plans.mjs';

const services = new Set(['Web Development','Software Development','SaaS Development','App Development','AI & Automation','Hosting & Maintenance','SEO & Analytics','Other']);
const goals = new Set(['Build something new','Improve an existing system','Connect existing systems','Get help defining the project']);
const roles = new Set(['super_admin','admin','project_manager','sales','technical','management_readonly']);
const canRead = new Set(['super_admin','admin','project_manager','sales','technical','management_readonly']);
const canManage = new Set(['super_admin','admin','project_manager','sales']);
const roleOf = (db, uid) => db.prepare('SELECT role FROM company_roles WHERE uid=?').get(uid)?.role;
const clean = (value, max) => typeof value === 'string' ? value.trim().slice(0,max) : '';
const validEmail = value => value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

export function installCompanyOperations(app, db, account) {
  const enabled = process.env.ENQUIRY_INTAKE_ENABLED === 'true';
  const notice = process.env.ENQUIRY_PRIVACY_NOTICE_VERSION || '';
  const retentionDays = Number(process.env.ENQUIRY_RETENTION_DAYS || 0);
  const configured = enabled && Boolean(notice) && Number.isSafeInteger(retentionDays) && retentionDays >= 1 && retentionDays <= 3650;
  const attempts = new Map();
  app.get('/api/company/enquiries/config', (_req,res) => res.json({enabled:configured, privacyNoticeVersion:configured?notice:null}));
  app.post('/api/company/enquiries', (req,res) => {
    if (!configured) return res.status(503).json({error:'Online enquiry submission is currently unavailable. Use the email option instead.'});
    if (clean(req.body?.website,120)) return res.status(200).json({reference:null});
    const now=Date.now();
    for(const [key,value] of attempts) if(value.until<=now) attempts.delete(key);
    const key=req.ip||'unknown';
    const entry=attempts.get(key)||{count:0,until:now+600_000};
    if(entry.count>=5 || (!attempts.has(key)&&attempts.size>=5000)) return res.status(429).json({error:'Please wait before submitting another enquiry.'});
    entry.count++; attempts.set(key,entry);
    const b=req.body||{};
    const name=clean(b.name,100), email=clean(b.email,254), phone=clean(b.phone,32), service=clean(b.service,80), goal=clean(b.goal,100);
    const business=clean(b.business,150), budget=clean(b.budget,80), requirements=clean(b.requirements,3000);
    if(name.length<2 || (email&&!validEmail(email)) || (phone && phone.replace(/\D/g,'').length<7) || (!phone&&!email) || !services.has(service) || !goals.has(goal) || b.privacyNoticeVersion!==notice || b.privacyAcknowledged!==true)
      return res.status(400).json({error:'Check the required fields and privacy acknowledgement.'});
    const created=new Date().toISOString();
    const reference='TB-'+new Date().toISOString().slice(0,10).replaceAll('-','')+'-'+randomBytes(4).toString('hex').toUpperCase();
    const expiresAt=new Date(Date.now()+retentionDays*86400000).toISOString();
    const result=transact(db,()=>{
      const inserted=db.prepare(`INSERT INTO company_enquiries(reference,name,email,phone,service,goal,business,budget,requirements,privacy_notice_version,created_at,updated_at,expires_at)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(reference,name,email,phone,service,goal,business,budget,requirements,notice,created,created,expiresAt);
      db.prepare("INSERT INTO company_notification_outbox(enquiry_id,kind,created_at) VALUES(?,'staff_enquiry_alert',?)").run(inserted.lastInsertRowid,created);
      return inserted;
    });
    res.status(201).json({reference,id:result.lastInsertRowid});
  });
  const purge=()=>db.prepare('DELETE FROM company_enquiries WHERE expires_at<=?').run(new Date().toISOString());
  purge();
  const retentionTimer=setInterval(purge,60*60*1000); retentionTimer.unref();
  app.get('/api/company/admin', (req,res)=>{
    const user=account(req); if(!user) return res.status(401).json({error:'Sign in required.'});
    const role=roleOf(db,user.id); if(!role||!canRead.has(role)) return res.status(403).json({error:'Company staff access required.'});
    const stats=db.prepare(`SELECT COUNT(*) total, COALESCE(SUM(status='new'),0) new, COALESCE(SUM(status='in_progress'),0) inProgress, COALESCE(SUM(status='waiting'),0) waiting, COALESCE(SUM(status='converted'),0) converted, COALESCE(SUM(status='closed'),0) closed FROM company_enquiries`).get();
    const enquiries=db.prepare(`SELECT e.id,e.reference,e.name,e.email,e.phone,e.service,e.goal,e.status,e.created_at createdAt,e.updated_at updatedAt,e.assigned_to assignedTo,u.username assignee
      FROM company_enquiries e LEFT JOIN users u ON u.id=e.assigned_to ORDER BY e.created_at DESC LIMIT 100`).all();
    res.json({role,stats,enquiries});
  });
  app.patch('/api/company/admin/enquiries/:id', (req,res)=>{
    const user=account(req); if(!user) return res.status(401).json({error:'Sign in required.'});
    const role=roleOf(db,user.id); if(!role||!canManage.has(role)) return res.status(403).json({error:'This role cannot update enquiries.'});
    const id=Number(req.params.id), body=req.body||{};
    if(!Number.isSafeInteger(id)||id<1) return res.status(400).json({error:'Invalid enquiry id.'});
    const current=db.prepare('SELECT id,status,assigned_to FROM company_enquiries WHERE id=?').get(id);
    if(!current) return res.status(404).json({error:'Enquiry not found.'});
    const status=body.status===undefined?current.status:body.status;
    if(!['new','in_progress','waiting','converted','closed'].includes(status)) return res.status(400).json({error:'Invalid enquiry status.'});
    let assigned=current.assigned_to;
    if(body.assignedTo!==undefined){
      assigned=body.assignedTo===null?null:Number(body.assignedTo);
      if(assigned!==null&&(!Number.isSafeInteger(assigned)||!db.prepare('SELECT 1 FROM users WHERE id=?').get(assigned))) return res.status(400).json({error:'Assignee account not found.'});
    }
    const now=new Date().toISOString();
    transact(db,()=>{
      db.prepare('UPDATE company_enquiries SET status=?,assigned_to=?,updated_at=? WHERE id=?').run(status,assigned,now,id);
      db.prepare('INSERT INTO company_audit_log(actor_uid,action,entity_type,entity_id,created_at) VALUES(?,?,?,?,?)').run(user.id,'enquiry.updated','enquiry',id,now);
      if(body.note!==undefined){const note=clean(body.note,2000);if(!note) throw Object.assign(Error('Note cannot be empty.'),{status:400});db.prepare('INSERT INTO company_enquiry_notes(enquiry_id,author_uid,note,created_at) VALUES(?,?,?,?)').run(id,user.id,note,now);}
    });
    res.json({id,status,assignedTo:assigned,updatedAt:now});
  });
  app.get('/api/company/admin/enquiries/:id/notes',(req,res)=>{
    const user=account(req); if(!user) return res.status(401).json({error:'Sign in required.'});
    const role=roleOf(db,user.id); if(!role||!canRead.has(role)) return res.status(403).json({error:'Company staff access required.'});
    const id=Number(req.params.id); if(!db.prepare('SELECT 1 FROM company_enquiries WHERE id=?').get(id)) return res.status(404).json({error:'Enquiry not found.'});
    res.json({notes:db.prepare('SELECT n.id,n.note,n.created_at createdAt,u.username author FROM company_enquiry_notes n JOIN users u ON u.id=n.author_uid WHERE n.enquiry_id=? ORDER BY n.id').all(id)});
  });
  app.get('/api/company/admin/summary', (req,res)=>{
    const user=account(req); if(!user) return res.status(401).json({error:'Sign in required.'});
    const role=roleOf(db,user.id); if(!role||!canRead.has(role)) return res.status(403).json({error:'Company staff access required.'});
    res.json({role, customerCount:0, quotes:{draft:0,approved:0,sent:0}, recentActivity:db.prepare('SELECT action,entity_type entityType,entity_id entityId,created_at createdAt FROM company_audit_log ORDER BY id DESC LIMIT 20').all()});
  });
}

export function assignCompanyRole(db, uid, role) {
  if (!Number.isSafeInteger(uid)||uid<1||!roles.has(role)) throw new Error('A valid existing user id and company role are required.');
  if (!db.prepare('SELECT 1 FROM users WHERE id=?').get(uid)) throw new Error('User does not exist.');
  db.prepare('INSERT INTO company_roles(uid,role,created_at) VALUES(?,?,?) ON CONFLICT(uid) DO UPDATE SET role=excluded.role').run(uid,role,new Date().toISOString());
}
