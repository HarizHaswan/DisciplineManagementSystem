CREATE TABLE IF NOT EXISTS IncidentParticipant (
  reportId INT NOT NULL,
  studentId VARCHAR(191) NOT NULL,
  involvement ENUM('suspect','victim','witness') NOT NULL,
  outcome VARCHAR(32),
  recordId INT UNIQUE,
  PRIMARY KEY (reportId,studentId),
  FOREIGN KEY (reportId) REFERENCES IncidentReport(id),
  FOREIGN KEY (studentId) REFERENCES Student(studentNumber),
  FOREIGN KEY (recordId) REFERENCES DisciplinaryRecord(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS CaseEventSubject (
  reportId INT NOT NULL,
  revision INT UNSIGNED NOT NULL,
  studentId VARCHAR(191) NOT NULL,
  PRIMARY KEY (reportId,revision),
  FOREIGN KEY (reportId,revision) REFERENCES CaseEvent(reportId,revision),
  FOREIGN KEY (reportId,studentId) REFERENCES IncidentParticipant(reportId,studentId)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
