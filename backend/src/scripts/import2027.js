// Run from backend. Default is a read-only preview. Use --apply to commit.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { withTransaction, closePool } from '../config/db.js';

const read = path => JSON.parse(fs.readFileSync(path, 'utf8'));
const names = read('private-backups/roster2027.json');
const items = read('sql/offences2027.json');
const apply = process.argv.includes('--apply');
const normalize = name => name.trim().toUpperCase().replace(/^(EN|PN|TC|TS|DR|TN|CIK)\.? +/, '');
assert.equal(names.length, 120);
assert.equal(new Set(names.map(normalize)).size, 120);
assert.equal(items.length, 320);
assert.equal(new Set(items.map(i => i.code)).size, 320);
assert.equal([...new Set(items.map(i => i.group[0]))].join(''), 'ABCDEFGHIJKLMNOPQ');

try {
  await withTransaction(async tx => {
    const users = await tx.query('SELECT username,name FROM User');
    const types = await tx.query('SELECT code,name,category,description FROM OffenceType');
    const teachers = [];
    const offences = [];
    for (const [index, name] of names.entries()) {
      const username = 'guru2027.' + String(index + 1).padStart(3, '0');
      const matches = users.filter(u => u.username.toLowerCase() === username ||
        normalize(u.name) === normalize(name));
      if (!matches.length) teachers.push([username,name]);
      else if (matches.length !== 1 || (matches[0].username !== username && !/^01\d{8,9}$/.test(matches[0].username)) || matches[0].name !== name)
        throw Error('Review roster conflict at row ' + (index + 4));
    }
    for (const {code, name, title, page, group} of items) {
      const description = group[0] + ' · ' + title + ' | KPM 11.3.1, ms. ' + page;
      const existing = types.find(t => t.code === code);
      if (!existing) offences.push([code,name,'Belum dinilai',description]);
      else if (existing.name !== name || existing.description !== description)
        throw Error('Review catalogue conflict at ' + code);
    }
    console.log({ apply, newTeachers: teachers.length, newOffences: offences.length });
    if (!apply) return;
    for (const [username,name] of teachers) {
      // Discard initial random secret. Admin issues a temporary password on demand.
      const hash = await bcrypt.hash(randomBytes(32).toString('hex'), 10);
      const result = await tx.query(
        "INSERT INTO User (username,name,role,password,updatedAt) VALUES (?,?,'TEACHER',?,NOW(3))",
        [username,name,hash]);
      await tx.query('INSERT INTO AccountAccess (userId,mustChangePassword) VALUES (?,1)', [result.insertId]);
    }
    if (offences.length) await tx.query(
      'INSERT INTO OffenceType (code,name,category,description) VALUES ?', [offences]);
  });
} catch (error) {
  console.error(error.code || error.message);
  process.exitCode = 1;
} finally {
  await closePool();
}
