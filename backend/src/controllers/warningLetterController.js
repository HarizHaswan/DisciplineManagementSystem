import { query, queryOne } from '../config/db.js';
import { mapOffence, mapStudent } from '../config/rows.js';
import { generateWarningPDF } from '../services/pdfService.js';

const getClassName = (semester, programType, kursusCode) => {
  if (programType === 'SVM') {
    return `${semester} SVM ${kursusCode}`;
  }
  return `${semester - 4} DVM ${kursusCode}`;
};

function presentStudent(row) {
  const student = mapStudent(row);
  return {
    ...student,
    program: student.kursus.name,
    kursusCode: student.kursus.code,
    kursusName: student.kursus.name,
    className: getClassName(student.semester, student.programType, student.kursus.code),
  };
}

export const getAllWarningLetters = async (req, res) => {
  try {
    const { month, studentId, status } = req.query;
    const userRole = req.user.role;
    const where = [];
    const params = [];

    if (studentId) {
      where.push('wl.studentId = ?');
      params.push(String(studentId));
    }

    if (month) {
      where.push('wl.month = ?');
      params.push(month);
    }

    if (userRole === 'TEACHER' && !req.user.canDirect) {
      where.push("wl.status = 'ISSUED'");
    } else if (status) {
      where.push('wl.status = ?');
      params.push(status);
    }

    const warningLetters = await query(
      `SELECT wl.id, wl.studentId, wl.warningTier, wl.issuedDate, wl.status, wl.month, wl.createdAt, wl.updatedAt,
              s.studentNumber, s.icNumber, s.name, s.email, s.studentPhone, s.kursusId, s.cohort,
              s.programType, s.semester, s.status AS studentStatus, s.parentName, s.parentPhone,
              s.createdAt AS studentCreatedAt, s.updatedAt AS studentUpdatedAt,
              k.id AS kursus_id, k.code AS kursus_code, k.name AS kursus_name
       FROM \`WarningLetter\` wl
       JOIN \`Student\` s ON s.studentNumber = wl.studentId
       JOIN \`Kursus\` k ON k.id = s.kursusId
       ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
       ORDER BY wl.issuedDate DESC`,
      params
    );

    const studentIds = [...new Set(warningLetters.map((wl) => wl.studentId))];
    const allStudentRecords = studentIds.length > 0
      ? await query(
          `SELECT r.id, r.studentId, r.offenceTypeId, r.teacherId, r.date, r.description, r.createdAt, r.warningLetterId,
                  o.id AS offenceType_id, o.code AS offenceType_code, o.name AS offenceType_name,
                  o.category AS offenceType_category, o.description AS offenceType_description,
                  u.id AS teacher_id, u.name AS teacher_name, u.role AS teacher_role,
                  w.warningTier
           FROM \`DisciplinaryRecord\` r
           JOIN \`OffenceType\` o ON o.id = r.offenceTypeId
           JOIN \`User\` u ON u.id = r.teacherId
           JOIN \`WarningLetter\` w ON w.id = r.warningLetterId
           WHERE r.studentId IN (?)
           ORDER BY r.date ASC, r.id ASC`,
          [studentIds]
        )
      : [];

    const formatted = warningLetters.map((wl) => {
      const student = presentStudent({
        studentNumber: wl.studentNumber,
        icNumber: wl.icNumber,
        name: wl.name,
        email: wl.email,
        studentPhone: wl.studentPhone,
        kursusId: wl.kursusId,
        cohort: wl.cohort,
        programType: wl.programType,
        semester: wl.semester,
        status: wl.studentStatus,
        parentName: wl.parentName,
        parentPhone: wl.parentPhone,
        createdAt: wl.studentCreatedAt,
        updatedAt: wl.studentUpdatedAt,
        kursus_id: wl.kursus_id,
        kursus_code: wl.kursus_code,
        kursus_name: wl.kursus_name,
      });

      const records = allStudentRecords
        .filter((rec) => rec.studentId === wl.studentId && rec.warningTier <= wl.warningTier)
        .map((rec) => {
          const offence = mapOffence(rec, { includeTeacher: true });
          delete offence.warningLetter;
          return offence;
        });

      return {
        id: wl.id,
        studentId: wl.studentId,
        warningTier: wl.warningTier,
        issuedDate: wl.issuedDate,
        status: wl.status,
        month: wl.month,
        createdAt: wl.createdAt,
        updatedAt: wl.updatedAt,
        records,
        student,
      };
    });

    return res.status(200).json(formatted);
  } catch (error) {
    console.error('Get All Warning Letters Error:', error);
    return res.status(500).json({ message: 'Internal server error while fetching warning letters.' });
  }
};

export const getWarningLetterPDF = async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      return res.status(400).json({ message: 'Invalid warning letter ID.' });
    }

    const warningLetter = await queryOne(
      `SELECT wl.*, s.studentNumber, s.icNumber, s.name, s.email, s.studentPhone, s.kursusId, s.cohort,
              s.programType, s.semester, s.status AS studentStatus, s.parentName, s.parentPhone,
              s.createdAt AS studentCreatedAt, s.updatedAt AS studentUpdatedAt,
              k.id AS kursus_id, k.code AS kursus_code, k.name AS kursus_name
       FROM \`WarningLetter\` wl
       JOIN \`Student\` s ON s.studentNumber = wl.studentId
       JOIN \`Kursus\` k ON k.id = s.kursusId
       WHERE wl.id = ?`,
      [id]
    );

    if (!warningLetter) {
      return res.status(404).json({ message: 'Warning letter not found.' });
    }

    if (req.user.role === 'TEACHER' && !req.user.canDirect && warningLetter.status !== 'ISSUED') {
      return res.status(403).json({ message: 'Teachers are not authorized to preview warning letter drafts.' });
    }

    const cumulativeRecords = await query(
      `SELECT r.id, r.date, r.description,
              o.id AS offenceType_id, o.code AS offenceType_code, o.name AS offenceType_name,
              o.category AS offenceType_category, o.description AS offenceType_description
       FROM \`DisciplinaryRecord\` r
       JOIN \`OffenceType\` o ON o.id = r.offenceTypeId
       JOIN \`WarningLetter\` w ON w.id = r.warningLetterId
       WHERE r.studentId = ? AND w.warningTier <= ?
       ORDER BY r.date ASC, r.id ASC`,
      [warningLetter.studentId, warningLetter.warningTier]
    );

    const student = presentStudent({
      studentNumber: warningLetter.studentNumber,
      icNumber: warningLetter.icNumber,
      name: warningLetter.name,
      email: warningLetter.email,
      studentPhone: warningLetter.studentPhone,
      kursusId: warningLetter.kursusId,
      cohort: warningLetter.cohort,
      programType: warningLetter.programType,
      semester: warningLetter.semester,
      status: warningLetter.studentStatus,
      parentName: warningLetter.parentName,
      parentPhone: warningLetter.parentPhone,
      createdAt: warningLetter.studentCreatedAt,
      updatedAt: warningLetter.studentUpdatedAt,
      kursus_id: warningLetter.kursus_id,
      kursus_code: warningLetter.kursus_code,
      kursus_name: warningLetter.kursus_name,
    });

    const pdfBytes = await generateWarningPDF(
      student,
      cumulativeRecords.map((record) => mapOffence(record)),
      warningLetter.warningTier, warningLetter
    );

    const safeStudentName = student.name.replace(/[^a-zA-Z0-9]/g, '_');
    const filename = `Surat_Amaran_${warningLetter.warningTier}_${safeStudentName}.pdf`;

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(Buffer.from(pdfBytes));
  } catch (error) {
    console.error('Get Warning Letter PDF Error:', error);
    return res.status(500).json({ message: 'Internal server error while generating warning letter PDF.' });
  }
};
