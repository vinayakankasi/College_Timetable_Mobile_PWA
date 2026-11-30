CREATE DATABASE IF NOT EXISTS college_tt CHARACTER SET utf8mb4;
USE college_tt;

CREATE TABLE classes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(40) NOT NULL UNIQUE,
  incharge_id VARCHAR(20) NULL            -- class in-charge (a staff user)
);

CREATE TABLE users (
  id VARCHAR(20) PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  name_ta VARCHAR(120) NULL,               -- name in Tamil
  role ENUM('hod','inc','staff','student') NOT NULL,
  class_id INT NULL,                       -- students only
  weekly_hrs INT NOT NULL DEFAULT 18,      -- staff weekly allotment
  pw_hash VARCHAR(100) NOT NULL,
  FOREIGN KEY (class_id) REFERENCES classes(id)
);

CREATE TABLE subjects (                    -- subject allocation (staff <-> class)
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  staff_id VARCHAR(20) NULL,               -- (old, not used any more - see subject_staff)
  kind VARCHAR(10) NOT NULL DEFAULT 'theory',   -- theory (a paper) | lab (practical) | project (extra hours, HOD allots)
  hours TINYINT NOT NULL DEFAULT 4,        -- hours per week
  code VARCHAR(20) NULL,                   -- subject code (printed on the internal sheet)
  class_id INT NOT NULL,
  FOREIGN KEY (staff_id) REFERENCES users(id),
  FOREIGN KEY (class_id) REFERENCES classes(id)
);

CREATE TABLE timetable (                   -- base weekly timetable
  class_id INT NOT NULL,
  day TINYINT NOT NULL CHECK (day BETWEEN 1 AND 6),   -- DAY ORDER 1-6 (not a weekday)
  period TINYINT NOT NULL CHECK (period BETWEEN 1 AND 5),
  subject_id INT NOT NULL,
  staff_id VARCHAR(20) NULL,               -- the ONE sharing staff who takes this period
  PRIMARY KEY (class_id, day, period),
  FOREIGN KEY (staff_id) REFERENCES users(id),
  FOREIGN KEY (class_id) REFERENCES classes(id),
  FOREIGN KEY (subject_id) REFERENCES subjects(id)
);

CREATE TABLE leaves (
  id INT AUTO_INCREMENT PRIMARY KEY,
  staff_id VARCHAR(20) NOT NULL,
  leave_date DATE NOT NULL,
  UNIQUE (staff_id, leave_date),
  FOREIGN KEY (staff_id) REFERENCES users(id)
);

CREATE TABLE substitutions (               -- one-day changes, base timetable untouched
  id INT AUTO_INCREMENT PRIMARY KEY,
  sub_date DATE NOT NULL,
  class_id INT NOT NULL,
  period TINYINT NOT NULL,
  orig_staff VARCHAR(20) NOT NULL,
  sub_staff VARCHAR(20) NOT NULL,
  subject_id INT NOT NULL,
  UNIQUE (sub_date, class_id, period),
  UNIQUE (sub_date, period, sub_staff),    -- a staff cannot cover two classes in one period
  FOREIGN KEY (class_id) REFERENCES classes(id),
  FOREIGN KEY (orig_staff) REFERENCES users(id),
  FOREIGN KEY (sub_staff) REFERENCES users(id),
  FOREIGN KEY (subject_id) REFERENCES subjects(id)
);

CREATE TABLE settings (                    -- day-order anchor: anchor_date is Day <anchor_order>
  k VARCHAR(30) PRIMARY KEY,
  v VARCHAR(120) NOT NULL
);

CREATE TABLE holidays (                    -- holidays do not use up a day order
  holiday_date DATE PRIMARY KEY,
  reason VARCHAR(80)
);

CREATE TABLE subject_choices (             -- staff who are willing to take an open paper
  subject_id INT NOT NULL,
  staff_id VARCHAR(20) NOT NULL,
  PRIMARY KEY (subject_id, staff_id),
  FOREIGN KEY (subject_id) REFERENCES subjects(id),
  FOREIGN KEY (staff_id) REFERENCES users(id)
);

CREATE TABLE subject_staff (               -- who handles a paper; 2-3 staff can SHARE it (units)
  subject_id INT NOT NULL,
  staff_id VARCHAR(20) NOT NULL,
  units VARCHAR(60) NOT NULL DEFAULT '',   -- e.g. '1,2'; blank = all units
  hours TINYINT NOT NULL DEFAULT 0,        -- weekly hours given to THIS staff for the paper
  PRIMARY KEY (subject_id, staff_id),
  FOREIGN KEY (subject_id) REFERENCES subjects(id),
  FOREIGN KEY (staff_id) REFERENCES users(id)
);

CREATE TABLE student_profiles (            -- student data form (can be downloaded as PDF)
  student_id VARCHAR(20) PRIMARY KEY,
  reg_no VARCHAR(30), dob VARCHAR(12), gender VARCHAR(10), blood_group VARCHAR(5),
  mobile VARCHAR(20), email VARCHAR(80), father_name VARCHAR(80), mother_name VARCHAR(80), parent_mobile VARCHAR(20),
  address VARCHAR(300),
  roll_no VARCHAR(20),                     -- set by HOD / class in-charge
  photo MEDIUMTEXT,                        -- JPEG as a data URL (small)
  FOREIGN KEY (student_id) REFERENCES users(id)
);

CREATE TABLE staff_profiles (              -- staff profile, each staff updates his own
  staff_id VARCHAR(20) PRIMARY KEY,
  designation VARCHAR(60), qualification VARCHAR(100), mobile VARCHAR(20), email VARCHAR(80),
  dob VARCHAR(12), gender VARCHAR(10), address VARCHAR(300),
  photo MEDIUMTEXT,                        -- JPEG as a data URL (small)
  FOREIGN KEY (staff_id) REFERENCES users(id)
);

CREATE TABLE internal_sheets (             -- internal assessment sheet of a paper: draft -> submitted -> approved (by HOD)
  subject_id INT PRIMARY KEY,
  status VARCHAR(10) NOT NULL DEFAULT 'draft',
  remarks VARCHAR(200),                    -- HOD note when a sheet is returned
  submitted_by VARCHAR(20), submitted_at DATETIME, approved_by VARCHAR(20), approved_at DATETIME
);

CREATE TABLE internal_marks (              -- t1, t2 out of 75 (-1 = AB absent); quiz, assgn out of 5
  subject_id INT NOT NULL,
  student_id VARCHAR(20) NOT NULL,
  t1 DECIMAL(4,1) NULL, t2 DECIMAL(4,1) NULL, quiz DECIMAL(3,1) NULL, assgn DECIMAL(3,1) NULL,
  PRIMARY KEY (subject_id, student_id)
);
INSERT IGNORE INTO settings VALUES ('sheet_college','KHADIR MOHIDEEN COLLEGE, ADIRAMPATTINAM'),
  ('sheet_dept','PG & RESEARCH DEPARTMENT OF COMPUTER SCIENCE'),('sheet_year','2026-2027'),('sheet_sem','ODD SEMESTER'),('sheet_month','NOVEMBER-2026');
