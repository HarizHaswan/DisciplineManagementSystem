import { readFileSync } from 'node:fs';
import { query, closePool } from '../config/db.js';

try {
  const sql = ['access','reports','cases','followup','participants','internalWarnings','lampiran'].map(name => readFileSync(new URL('../../sql/' + name + '.sql', import.meta.url), 'utf8')).join('\n');
  for (const statement of sql.split(';').filter(s => s.trim())) await query(statement);
  console.log('Access and reporting tables ready.');
} finally {
  await closePool();
}
