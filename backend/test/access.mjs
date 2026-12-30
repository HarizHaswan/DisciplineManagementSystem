// Run only against a disposable migrated database named kva_verify_<digits>.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import express from 'express';
import bcrypt from 'bcryptjs';
import { query, getDbConfig, closePool } from '../src/config/db.js';
import auth from '../src/routes/authRoutes.js';
import students from '../src/routes/studentRoutes.js';
import cases from '../src/routes/cases.js';
import analytics from '../src/routes/analyticsRoutes.js';

assert.match(getDbConfig().database, /^kva_verify_\d+$/);
const app = express();
app.use(express.json());
app.use('/auth', auth);
app.use('/students', students);
app.use('/cases', cases);
app.use('/analytics', analytics);
const server = app.listen(0, '127.0.0.1');
await new Promise(resolve => server.once('listening', resolve));
async function request(path, status, token, body, method = body ? 'POST' : 'GET') {
  const response = await fetch('http://127.0.0.1:' + server.address().port + path, {
    method, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify(body),
  });
  assert.equal(response.status, status, path + ' got ' + response.status);
  if (status === 200 || status === 201) return response.json();
}
try {
  const username = randomUUID(), password = randomUUID();
  await query("INSERT INTO User (name,username,password,role,updatedAt) VALUES ('Legacy',?,?,'ADMIN',NOW())",
    [username, await bcrypt.hash(password, 10)]);
  const admin = await request('/auth/login', 200, null, {username,password});
  const users = '/auth/users';
  await request(users,401);
  await request(users+'/'+admin.user.id,403,admin.token,{},'PUT');
  const created = await request('/auth/register',201,admin.token,{username:randomUUID(),name:'Test Teacher'});
  const login = password => ({username:created.user.username,password});
  const issue = users+'/'+created.user.id+'/reset-password';
  const defaultPassword = process.env.TEACHER_DEFAULT_PASSWORD;
  const reset = {sessionVersion:0,confirmed:true};
  await request(issue,400,admin.token,{sessionVersion:0});
  await request(issue,204,admin.token,reset);
  await request(issue,409,admin.token,reset);
  await request('/auth/login',401,null,login(created.temporaryPassword));
  const temp = await request('/auth/login',200,null,login(defaultPassword));
  await request('/auth/me',200,temp.token);
  await request('/students',200,temp.token);
  const again = await request('/auth/login',200,null,login(defaultPassword));
  await request('/students',200,again.token);
  await request('/cases',403,again.token);
  await request('/analytics/dashboard',403,temp.token);
  const next = randomUUID().slice(0,10);
  await request('/auth/password',400,temp.token,{currentPassword:defaultPassword,newPassword:next.slice(0,9)});
  await request('/auth/password',204,temp.token,{currentPassword:defaultPassword,newPassword:next});
  await request('/auth/me',401,temp.token);
  await request('/auth/login',401,null,login(created.temporaryPassword));
  const changed = await request('/auth/login',200,null,login(next));
  await request(issue,403,changed.token,reset);
  await request(issue,204,admin.token,{...reset,sessionVersion:changed.user.sessionVersion});
  await request('/auth/me',401,changed.token);
  await request('/auth/login',401,null,login(next));
  const teacher = await request('/auth/login',200,null,login(defaultPassword));
  await request(users,403,teacher.token);
  await request('/analytics/dashboard',403,teacher.token);
  const path = users+'/'+teacher.user.id;
  const change = {...teacher.user,appointments:['KU_DISIPLIN','KAUNSELOR']};
  await request(path,403,teacher.token,change,'PUT');
  await request(path,400,admin.token,{...change,appointments:['UNKNOWN']},'PUT');
  await request(path,204,admin.token,change,'PUT');
  await request(path,409,admin.token,change,'PUT');
  await request('/auth/me',401,teacher.token);
  const reviewer = await request('/auth/login',200,null,login(defaultPassword));
  assert.equal(reviewer.user.canReviewCases,true);
  assert.equal(reviewer.user.appointments.length,2);
  await request('/analytics/dashboard',200,reviewer.token);
  assert.equal(reviewer.user.isAdmin,true);
  assert.equal(reviewer.user.role,'TEACHER');
  await request(users,200,reviewer.token);
  const other = await request('/auth/register',201,reviewer.token,{username:randomUUID(),name:'Other Teacher'});
  const fresh = await request('/auth/login',200,null,{username:other.user.username,password:other.temporaryPassword});
  await request('/students',200,fresh.token);
  const otherPath = users+'/'+other.user.id;
  await request(otherPath,409,reviewer.token,{...other.user,appointments:['KU_DISIPLIN']},'PUT');
  await request(users+'/'+admin.user.id+'/reset-password',409,reviewer.token,reset);
  await request(path+'/reset-password',403,reviewer.token,reset);
  await request(otherPath+'/reset-password',204,reviewer.token,reset);
  const refreshed=(await request(users,200,reviewer.token)).users.find(u=>u.id===other.user.id);
  await request(otherPath,204,reviewer.token,{...refreshed,appointments:['TPSA']},'PUT');
  const officer=await request('/auth/login',200,null,{username:other.user.username,password:defaultPassword});
  const queue=await request('/cases',200,officer.token);
  assert.ok(queue.officers.some(o=>o.id===other.user.id));
  await request(path,204,admin.token,{...reviewer.user,appointments:['KJ_HEP']},'PUT');
  await request(users,401,reviewer.token);
  const hep=await request('/auth/login',200,null,login(defaultPassword));
  assert.equal(hep.user.isAdmin,false);
  assert.equal(hep.user.canReviewCases,true);
  await request(users,403,hep.token);
  await request(path,204,admin.token,{...hep.user,active:false},'PUT');
  await request('/auth/me',401,reviewer.token);
  await request('/auth/login',401,null,login(defaultPassword));
  const list = await request(users,200,admin.token);
  assert.equal(Object.keys(list.positions).length,7);
  assert.ok(list.users.every(u => !('password' in u)));
  console.log('Access integration checks passed.');
} finally {
  server.close();
  await closePool();
}
