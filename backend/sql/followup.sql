CREATE TABLE IF NOT EXISTS FollowUpEvent (
  id INT AUTO_INCREMENT PRIMARY KEY,
  reportId INT NOT NULL,
  actorId INT NOT NULL,
  kind VARCHAR(32) NOT NULL,
  details JSON NOT NULL,
  recordedAt DATETIME(3) NOT NULL,
  INDEX (reportId,id),
  FOREIGN KEY (reportId) REFERENCES IncidentReport(id),
  FOREIGN KEY (actorId) REFERENCES User(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS CounsellingReferral (
  id INT PRIMARY KEY,
  counsellorId INT NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'Baharu',
  FOREIGN KEY (id) REFERENCES FollowUpEvent(id),
  FOREIGN KEY (counsellorId) REFERENCES User(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS CounsellingSession (
  id INT AUTO_INCREMENT PRIMARY KEY,
  referralId INT NOT NULL,
  authorId INT NOT NULL,
  status VARCHAR(32) NOT NULL,
  privateNote TEXT NOT NULL,
  recordedAt DATETIME(3) NOT NULL,
  FOREIGN KEY (referralId) REFERENCES CounsellingReferral(id),
  FOREIGN KEY (authorId) REFERENCES User(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS CounsellingSchedule (
  sessionId INT PRIMARY KEY,
  sessionAtMYT DATETIME NOT NULL,
  nextDate DATE NULL,
  FOREIGN KEY (sessionId) REFERENCES CounsellingSession(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
