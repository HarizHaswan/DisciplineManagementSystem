CREATE TABLE IF NOT EXISTS CaseReview (
  reportId INT PRIMARY KEY,
  ownerId INT NOT NULL,
  revision INT UNSIGNED NOT NULL,
  outcome VARCHAR(32),
  recordId INT UNIQUE,
  FOREIGN KEY (reportId) REFERENCES IncidentReport(id),
  FOREIGN KEY (ownerId) REFERENCES User(id),
  FOREIGN KEY (recordId) REFERENCES DisciplinaryRecord(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS CaseEvent (
  reportId INT NOT NULL,
  revision INT UNSIGNED NOT NULL,
  actorId INT NOT NULL,
  ownerId INT NOT NULL,
  actionCode VARCHAR(24) NOT NULL,
  status VARCHAR(32) NOT NULL,
  note TEXT NOT NULL,
  happenedAt DATETIME(3) NOT NULL,
  PRIMARY KEY (reportId, revision),
  FOREIGN KEY (reportId) REFERENCES CaseReview(reportId),
  FOREIGN KEY (actorId) REFERENCES User(id),
  FOREIGN KEY (ownerId) REFERENCES User(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
