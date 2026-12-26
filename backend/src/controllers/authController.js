import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { randomBytes } from 'node:crypto';
import { query, queryOne, withTransaction } from '../config/db.js';
import { account, accountSql, positions, profile } from '../services/access.js';

const password = z.string().min(12).refine(s => Buffer.byteLength(s) <= 72);
const access = z.object({
  role: z.enum(['ADMIN', 'TEACHER']),
  active: z.boolean(),
  appointments: z.array(z.enum(Object.keys(positions))).max(7)
    .refine(a => new Set(a).size === a.length),
});
// Keep text usernames for administrators. Canonicalise Malaysian mobile numbers
// before both the login attempt counter and the account lookup.
const usernameSchema = z.string().trim().min(3).max(191).toLowerCase().transform(value => {
  const digits = value.replace(/[\s()-]/g, '').replace(/^\+?60(?=1)/, '0');
  return /^01\d{8,9}$/.test(digits) ? digits : value;
});

const registration = z.object({
  username: usernameSchema,
  name: z.string().trim().min(2).max(191),
  role: access.shape.role.default('TEACHER'),
});

export const handle = fn => async (req, res) => {
  try {
    await fn(req, res);
  } catch (error) {
    if (error instanceof z.ZodError) return res.status(400).json({ message: 'Maklumat tidak sah.' });
    if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ message: 'Nama pengguna telah digunakan.' });
    console.error('Account operation failed', error.code || error.name);
    res.status(500).json({ message: 'Operasi akaun gagal.' });
  }
};

const failures = new Map();
setInterval(() => {
  for (const [key, entry] of failures) if (entry.until <= Date.now()) failures.delete(key);
}, 60000).unref();

export const login = handle(async (req, res) => {
  const { username, password } = z.object({
    username: usernameSchema,
    password: z.string().min(1),
  }).parse(req.body);
  const key = JSON.stringify([req.ip, username]);
  let entry = failures.get(key);
  if (!entry || entry.until <= Date.now()) {
    entry = { count: 0, until: Date.now() + 900000 };
    failures.set(key, entry);
  }
  if (++entry.count > 10) return res.status(429).json({ message: 'Cuba semula dalam 15 minit.' });
  const row = await queryOne(`SELECT u.id,u.password,COALESCE(a.sessionVersion,0) version
    FROM User u LEFT JOIN AccountAccess a ON a.userId=u.id WHERE u.username=?`, [username]);
  const user = row && await bcrypt.compare(password, row.password) && await account(row.id);
  if (!user?.active || row.version !== user.sessionVersion) {
    return res.status(401).json({ message: 'Nama pengguna atau kata laluan tidak sah.' });
  }
  failures.delete(key);
  const token = jwt.sign({ id: user.id, version: user.sessionVersion }, process.env.JWT_SECRET,
    { expiresIn: user.mustChangePassword ? '15m' : process.env.JWT_EXPIRES_IN || '8h' });
  res.set('Cache-Control','no-store').json({ token, user });
});

export const getMe = (req, res) => res.json({ user: req.user });

export const listUsers = handle(async (req, res) => {
  res.json({ positions, users: (await query(accountSql + ' ORDER BY u.name')).map(profile) });
});

const audit = (tx, actor, id, details) => tx.query(
  'INSERT INTO AccessHistory (actorId,userId,details) VALUES (?,?,?)',
  [actor, id, JSON.stringify(details)]);

export const register = handle(async (req, res) => {
  const { username, name, role } = registration.parse(req.body);
  const temporaryPassword = randomBytes(18).toString('base64url');
  const hash = await bcrypt.hash(temporaryPassword, 12);
  const id = await withTransaction(async tx => {
    const { insertId } = await tx.query(
      'INSERT INTO User (username,password,name,role,updatedAt) VALUES (?,?,?,?,NOW(3))',
      [username, hash, name, role]);
    await tx.query('INSERT INTO AccountAccess (userId,mustChangePassword) VALUES (?,1)', [insertId]);
    await audit(tx, req.user.id, insertId, { event: 'created', role });
    return insertId;
  });
  res.set('Cache-Control','no-store').status(201).json({ user: await account(id), temporaryPassword });
});

export const updateAccess = handle(async (req, res) => {
  const id = z.coerce.number().int().positive().parse(req.params.id);
  if (id === req.user.id) return res.status(403).json({ message: 'Akses sendiri tidak boleh diubah.' });
  const input = access.extend({ sessionVersion: z.number().int().nonnegative() }).parse(req.body);
  const status = await withTransaction(async tx => {
    const actor = await tx.one(accountSql + ' WHERE u.id=? FOR UPDATE', [req.user.id]);
    if (!actor.active || actor.role !== 'ADMIN' || actor.sessionVersion !== req.user.sessionVersion) return 403;
    const row = await tx.one(accountSql + ' WHERE u.id=? FOR UPDATE', [id]);
    if (!row) return 404;
    if (row.sessionVersion !== input.sessionVersion) return 409;
    await tx.query('UPDATE User SET role=?,updatedAt=NOW(3) WHERE id=?', [input.role,id]);
    await tx.query(`INSERT INTO AccountAccess (userId,active,sessionVersion) VALUES (?,?,1)
      ON DUPLICATE KEY UPDATE active=?,sessionVersion=sessionVersion+1`, [id,input.active,input.active]);
    await tx.query('DELETE FROM UserAppointment WHERE userId=?', [id]);
    for (const code of input.appointments) {
      await tx.query('INSERT INTO UserAppointment (userId,positionCode) VALUES (?,?)', [id,code]);
    }
    await audit(tx, req.user.id, id, { event: 'access', previous: {
      role: row.role, active: row.active, appointments: profile(row).appointments }, next: input });
    return 204;
  });
  res.sendStatus(status);
});

export const changePassword = handle(async (req, res) => {
  const { currentPassword, newPassword } = z.object({
    currentPassword: z.string().min(1), newPassword: password,
  }).parse(req.body);
  const { id, sessionVersion } = req.user;
  const row = await queryOne('SELECT password FROM User WHERE id=?', [id]);
  if (!await bcrypt.compare(currentPassword, row.password) || await bcrypt.compare(newPassword, row.password)) {
    return res.status(400).json({ message: 'Semak kata laluan semasa dan pilih kata laluan baharu yang berbeza.' });
  }
  const hash = await bcrypt.hash(newPassword, 12);
  const status = await withTransaction(async tx => {
    const current = await tx.one(accountSql + ' WHERE u.id=? FOR UPDATE', [id]);
    if (!current.active || current.sessionVersion !== sessionVersion) return 409;
    await tx.query('UPDATE User SET password=?,updatedAt=NOW(3) WHERE id=?', [hash,id]);
    await tx.query(`INSERT INTO AccountAccess (userId,sessionVersion) VALUES (?,1)
      ON DUPLICATE KEY UPDATE mustChangePassword=0,sessionVersion=sessionVersion+1`, [id]);
    await audit(tx, id, id, { event: 'password_changed' });
    return 204;
  });
  res.sendStatus(status);
});
export const issueTemporary = handle(async (req, res) => {
  const id = z.coerce.number().int().positive().parse(req.params.id);
  const temporaryPassword = randomBytes(18).toString('base64url');
  const hash = await bcrypt.hash(temporaryPassword, 12);
  const user = await withTransaction(async tx => {
    const actor = await tx.one(accountSql + ' WHERE u.id=? FOR UPDATE', [req.user.id]);
    if (!actor.active || actor.role !== 'ADMIN' || actor.sessionVersion !== req.user.sessionVersion) return null;
    const row = await tx.one(accountSql + ' WHERE u.id=? FOR UPDATE', [id]);
    if (!row?.active || !row.mustChangePassword || row.role !== 'TEACHER' ||
        row.sessionVersion !== req.body.sessionVersion) return null;
    await tx.query('UPDATE User SET password=?,updatedAt=NOW(3) WHERE id=?', [hash,id]);
    await tx.query('UPDATE AccountAccess SET sessionVersion=sessionVersion+1 WHERE userId=?', [id]);
    await audit(tx, actor.id, id, { event: 'temporary_password_issued' });
    return profile(row);
  });
  if (!user) return res.status(409).json({ message: 'Semak status akaun dan muat semula.' });
  res.set('Cache-Control','no-store').json({ user, temporaryPassword });
});
