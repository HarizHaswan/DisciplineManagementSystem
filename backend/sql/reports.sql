CREATE TABLE IF NOT EXISTS IncidentReport (
  id INT AUTO_INCREMENT PRIMARY KEY,
  reporterId INT NOT NULL,
  requestId CHAR(36) NOT NULL,
  fingerprint CHAR(64) NOT NULL,
  studentId VARCHAR(191) NOT NULL,
  offenceTypeId INT NOT NULL,
  occurredAt DATETIME NOT NULL,
  location VARCHAR(200) NOT NULL,
  description TEXT NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'Baharu',
  submittedAt DATETIME(3) NOT NULL,
  UNIQUE KEY (reporterId, requestId),
  FOREIGN KEY (reporterId) REFERENCES User(id),
  FOREIGN KEY (studentId) REFERENCES Student(studentNumber),
  FOREIGN KEY (offenceTypeId) REFERENCES OffenceType(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS IncidentEvidence (
  id INT AUTO_INCREMENT PRIMARY KEY,
  reportId INT NOT NULL,
  fileName VARCHAR(180) NOT NULL,
  mime VARCHAR(32) NOT NULL,
  content MEDIUMBLOB NOT NULL,
  FOREIGN KEY (reportId) REFERENCES IncidentReport(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS EvidenceDownload (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  evidenceId INT NOT NULL,
  userId INT NOT NULL,
  downloadedAt DATETIME(3) NOT NULL,
  FOREIGN KEY (evidenceId) REFERENCES IncidentEvidence(id),
  FOREIGN KEY (userId) REFERENCES User(id)
) ENGINE=InnoDB;
