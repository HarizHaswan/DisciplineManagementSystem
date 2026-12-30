import { z } from 'zod';
import { query, queryOne } from '../config/db.js';
import { mapOffence, OFFENCE_COLUMNS, OFFENCE_JOINS } from '../config/rows.js';

const offenceRecordSchema = z.object({
  studentId: z.string().min(3, 'Student ID (No. Pelajar) must be at least 3 characters'),
  offenceTypeId: z.number().int('Offence Type ID must be an integer'),
  date: z.string().optional(),
  description: z.string().min(5, 'Description must be at least 5 characters'),
});

async function findOffence(id, { includeTeacherRole = true } = {}) {
  const row = await queryOne(
    `SELECT ${OFFENCE_COLUMNS} ${OFFENCE_JOINS} WHERE r.id = ?`,
    [id]
  );
  if (!row) return null;
  return mapOffence(row, { includeStudent: true, includeTeacher: true, includeTeacherRole });
}

export const getAllOffences = async (req, res) => {
  try {
    const { studentId, category, search, startDate, endDate } = req.query;
    const where = [];
    const params = [];

    if (studentId) {
      where.push('r.studentId = ?');
      params.push(studentId);
    }

    if (category) {
      where.push('o.category = ?');
      params.push(category);
    }

    if (startDate) {
      where.push('r.date >= ?');
      params.push(new Date(startDate));
    }

    if (endDate) {
      where.push('r.date <= ?');
      params.push(new Date(endDate));
    }

    if (search) {
      const term = `%${search}%`;
      where.push('(s.name LIKE ? OR s.icNumber LIKE ? OR r.description LIKE ?)');
      params.push(term, term, term);
    }

    const rows = await query(
      `SELECT ${OFFENCE_COLUMNS}, COALESCE(c.reportId,p.reportId) reportId
       ${OFFENCE_JOINS}
       LEFT JOIN CaseReview c ON c.recordId=r.id LEFT JOIN IncidentParticipant p ON p.recordId=r.id
       ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
       ORDER BY r.date DESC`,
      params
    );

    return res.status(200).json(rows.map(row => ({
      ...mapOffence(row, { includeStudent: true, includeTeacher: true }),
      reportId: row.reportId,
    })));
  } catch (error) {
    console.error('Get All Offences Error:', error);
    return res.status(500).json({ message: 'Internal server error while fetching offence records.' });
  }
};

export const getOffenceById = async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      return res.status(400).json({ message: 'Invalid record ID.' });
    }

    const record = await findOffence(id, { includeTeacherRole: false });
    if (!record) {
      return res.status(404).json({ message: 'Disciplinary record not found.' });
    }

    return res.status(200).json(record);
  } catch (error) {
    console.error('Get Offence By ID Error:', error);
    return res.status(500).json({ message: 'Internal server error while retrieving record.' });
  }
};

export const updateOffence = async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      return res.status(400).json({ message: 'Invalid record ID.' });
    }

    const validation = offenceRecordSchema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({ errors: validation.error.errors });
    }

    const { studentId, offenceTypeId, date, description } = validation.data;

    if (await queryOne('SELECT reportId FROM CaseReview WHERE recordId=? UNION ALL SELECT reportId FROM IncidentParticipant WHERE recordId=?',[id,id])) {
      return res.status(409).json({message:'Rekod keputusan kes dilindungi.'});
    }
    const record = await queryOne('SELECT id, date FROM `DisciplinaryRecord` WHERE id = ?', [id]);
    if (!record) {
      return res.status(404).json({ message: 'Disciplinary record not found.' });
    }

    const studentExist = await queryOne('SELECT studentNumber FROM `Student` WHERE studentNumber = ?', [studentId]);
    if (!studentExist) return res.status(404).json({ message: 'Student not found.' });

    const oTypeExist = await queryOne('SELECT id FROM `OffenceType` WHERE id = ?', [offenceTypeId]);
    if (!oTypeExist) return res.status(404).json({ message: 'Offence type not found.' });

    await query(
      `UPDATE \`DisciplinaryRecord\`
       SET studentId = ?, offenceTypeId = ?, date = ?, description = ?
       WHERE id = ?`,
      [studentId, offenceTypeId, date ? new Date(date) : record.date, description, id]
    );

    const updatedRecord = await findOffence(id);
    delete updatedRecord.teacher;

    return res.status(200).json({
      message: 'Record updated successfully.',
      record: updatedRecord,
    });
  } catch (error) {
    console.error('Update Offence Error:', error);
    return res.status(500).json({ message: 'Internal server error while updating record.' });
  }
};

export const deleteOffence = async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      return res.status(400).json({ message: 'Invalid record ID.' });
    }

    if (await queryOne('SELECT reportId FROM CaseReview WHERE recordId=? UNION ALL SELECT reportId FROM IncidentParticipant WHERE recordId=?',[id,id])) {
      return res.status(409).json({message:'Rekod keputusan kes dilindungi.'});
    }
    const record = await queryOne('SELECT id FROM `DisciplinaryRecord` WHERE id = ?', [id]);
    if (!record) {
      return res.status(404).json({ message: 'Disciplinary record not found.' });
    }

    await query('DELETE FROM `DisciplinaryRecord` WHERE id = ?', [id]);
    return res.status(200).json({ message: 'Disciplinary record deleted successfully.' });
  } catch (error) {
    console.error('Delete Offence Error:', error);
    return res.status(500).json({ message: 'Internal server error while deleting record.' });
  }
};
