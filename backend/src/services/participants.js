import { z } from 'zod';
import { query } from '../config/db.js';

const group = z.array(z.object({
  studentId:z.string().trim().min(1).max(191),
  involvement:z.enum(['suspect','victim','witness']),
}).strict()).min(2);

// Reports with no participant rows use the original single-student workflow.
export function parseGroup(form,studentId) {
  if (!form.has('participants')) return [];
  try {
    const people = group.parse(JSON.parse(form.get('participants')));
    if (form.getAll('participants').length !== 1 ||
        new Set(people.map(p=>p.studentId.toUpperCase())).size !== people.length ||
        !people.some(p=>p.studentId===studentId && p.involvement==='suspect')) return null;
    return people;
  } catch { return null; }
}

export async function withPeople(rows) {
  if (!rows.length) return rows;
  const people = await query(`SELECT p.*,s.name student FROM IncidentParticipant p
    JOIN Student s ON s.studentNumber=p.studentId
    WHERE p.reportId IN (?) ORDER BY p.involvement,s.name`,[rows.map(r=>r.id)]);
  const reports = new Map(rows.map(r=>[r.id,r]));
  for (const person of people) (reports.get(person.reportId).participants ??= []).push(person);
  return rows;
}
