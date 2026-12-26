import { queryOne } from '../config/db.js';

export const positions = {
  PENGARAH: 'Pengarah',
  TPSA: 'Timbalan Pengarah Sokongan Akademik',
  KJ_HEP: 'Ketua Jabatan Hal Ehwal Pelajar',
  KU_PELAJAR: 'Ketua Unit Pengurusan Pelajar',
  KU_DISIPLIN: 'Ketua Unit Disiplin',
  KU_ASRAMA: 'Ketua Unit Pengurusan Asrama',
  KAUNSELOR: 'Kaunselor',
};

export const accountSql = `SELECT u.id, u.username, u.name, u.role,
  COALESCE(a.active,1) active, COALESCE(a.mustChangePassword,0) mustChangePassword,
  COALESCE(a.sessionVersion,0) sessionVersion,
  (SELECT GROUP_CONCAT(p.positionCode ORDER BY p.positionCode)
   FROM UserAppointment p WHERE p.userId=u.id) AS appointments
  FROM \`User\` u LEFT JOIN AccountAccess a ON a.userId=u.id`;

export function profile(row) {
  const appointments = row.appointments?.split(',') || [];
  const reviewer = appointments.some(code => ['TPSA','KJ_HEP','KU_DISIPLIN'].includes(code));
  return {
    ...row, appointments, active: Boolean(row.active),
    mustChangePassword: Boolean(row.mustChangePassword),
    canViewAnalytics: row.role === 'ADMIN' || reviewer || appointments.includes('PENGARAH'),
    canReviewCases: reviewer,
    canDirect: appointments.includes('PENGARAH'),
    canCounsel: appointments.includes('KAUNSELOR'),
    canFollowUp: reviewer || appointments.includes('PENGARAH'),
  };
}

export async function account(id) {
  const row = await queryOne(accountSql + ' WHERE u.id=?', [id]);
  return row && profile(row);
}
