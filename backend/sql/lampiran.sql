CREATE TABLE IF NOT EXISTS SopDocument (
  id INT AUTO_INCREMENT PRIMARY KEY,
  reportId INT NOT NULL,
  dayNo TINYINT NOT NULL,
  stage ENUM('draft','verified','returned','sent') NOT NULL,
  actorId INT NOT NULL,
  createdAt DATETIME(3) NOT NULL,
  payload JSON NOT NULL,
  document LONGBLOB,
  INDEX(reportId,dayNo,id),
  FOREIGN KEY(reportId) REFERENCES IncidentReport(id),
  FOREIGN KEY(actorId) REFERENCES User(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
