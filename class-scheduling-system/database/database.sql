DROP DATABASE IF EXISTS ces_db;
CREATE DATABASE ces_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE ces_db;

CREATE TABLE users (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  email         VARCHAR(150) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role          ENUM('admin','dept_head','faculty') NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email)
) ENGINE=InnoDB;

CREATE TABLE terms (
  id                  INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name                VARCHAR(60) NOT NULL,
  submission_deadline DATE NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_terms_name (name)
) ENGINE=InnoDB;

CREATE TABLE faculty (
  id                 INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id            INT UNSIGNED NOT NULL,
  department         VARCHAR(100) NOT NULL,
  max_units_per_week TINYINT UNSIGNED NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_faculty_user (user_id),
  CONSTRAINT fk_faculty_user FOREIGN KEY (user_id)
    REFERENCES users (id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT ck_faculty_units CHECK (max_units_per_week BETWEEN 1 AND 40)
) ENGINE=InnoDB;

CREATE TABLE faculty_availability (
  id              INT UNSIGNED NOT NULL AUTO_INCREMENT,
  faculty_id      INT UNSIGNED NOT NULL,
  term_id         INT UNSIGNED NOT NULL,
  day             ENUM('Mon','Tue','Wed','Thu','Fri','Sat') NOT NULL,
  start_time      TIME NOT NULL,
  end_time        TIME NOT NULL,
  preference_rank TINYINT UNSIGNED NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY uq_avail_block (faculty_id, term_id, day, start_time),
  KEY ix_avail_term (term_id),
  CONSTRAINT fk_avail_faculty FOREIGN KEY (faculty_id)
    REFERENCES faculty (id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_avail_term FOREIGN KEY (term_id)
    REFERENCES terms (id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT ck_avail_time CHECK (end_time > start_time),
  CONSTRAINT ck_avail_rank CHECK (preference_rank >= 1)
) ENGINE=InnoDB;

CREATE TABLE subjects (
  id                 INT UNSIGNED NOT NULL AUTO_INCREMENT,
  code               VARCHAR(20) NOT NULL,
  title              VARCHAR(150) NOT NULL,
  units              TINYINT UNSIGNED NOT NULL,
  required_room_type ENUM('lecture','computer_lab','science_lab') NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_subjects_code (code),
  CONSTRAINT ck_subjects_units CHECK (units BETWEEN 1 AND 6)
) ENGINE=InnoDB;

CREATE TABLE rooms (
  id        INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name      VARCHAR(40) NOT NULL,
  capacity  SMALLINT UNSIGNED NOT NULL,
  room_type ENUM('lecture','computer_lab','science_lab') NOT NULL,
  equipment VARCHAR(255) NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_rooms_name (name),
  CONSTRAINT ck_rooms_capacity CHECK (capacity > 0)
) ENGINE=InnoDB;

CREATE TABLE room_blocks (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  room_id    INT UNSIGNED NOT NULL,
  day        ENUM('Mon','Tue','Wed','Thu','Fri','Sat') NOT NULL,
  start_time TIME NOT NULL,
  end_time   TIME NOT NULL,
  reason     VARCHAR(150) NOT NULL,
  PRIMARY KEY (id),
  KEY ix_blocks_room_day (room_id, day),
  CONSTRAINT fk_blocks_room FOREIGN KEY (room_id)
    REFERENCES rooms (id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT ck_blocks_time CHECK (end_time > start_time)
) ENGINE=InnoDB;

CREATE TABLE sections (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT,
  subject_id   INT UNSIGNED NOT NULL,
  term_id      INT UNSIGNED NOT NULL,
  faculty_id   INT UNSIGNED NOT NULL,
  section_name VARCHAR(30) NOT NULL,
  enrollment   SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  UNIQUE KEY uq_section (subject_id, term_id, section_name),
  KEY ix_sections_term (term_id),
  KEY ix_sections_faculty (faculty_id, term_id),
  CONSTRAINT fk_sections_subject FOREIGN KEY (subject_id)
    REFERENCES subjects (id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_sections_term FOREIGN KEY (term_id)
    REFERENCES terms (id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_sections_faculty FOREIGN KEY (faculty_id)
    REFERENCES faculty (id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

CREATE TABLE schedule_slots (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  section_id  INT UNSIGNED NOT NULL,
  term_id     INT UNSIGNED NOT NULL,
  faculty_id  INT UNSIGNED NOT NULL,
  room_id     INT UNSIGNED NOT NULL,
  day         ENUM('Mon','Tue','Wed','Thu','Fri','Sat') NOT NULL,
  start_time  TIME NOT NULL,
  end_time    TIME NOT NULL,
  is_locked   TINYINT(1) NOT NULL DEFAULT 0,
  status      ENUM('draft','approved','published','cancelled') NOT NULL DEFAULT 'draft',
  active_flag TINYINT GENERATED ALWAYS AS (IF(status = 'cancelled', NULL, 1)) STORED,
  PRIMARY KEY (id),
  UNIQUE KEY uq_slot_room    (term_id, room_id,    day, start_time, active_flag),
  UNIQUE KEY uq_slot_faculty (term_id, faculty_id, day, start_time, active_flag),
  UNIQUE KEY uq_slot_section (term_id, section_id, day, start_time, active_flag),
  KEY ix_slots_section (section_id),
  KEY ix_slots_faculty (faculty_id),
  KEY ix_slots_room (room_id),
  CONSTRAINT fk_slots_section FOREIGN KEY (section_id)
    REFERENCES sections (id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_slots_term FOREIGN KEY (term_id)
    REFERENCES terms (id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_slots_faculty FOREIGN KEY (faculty_id)
    REFERENCES faculty (id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_slots_room FOREIGN KEY (room_id)
    REFERENCES rooms (id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT ck_slots_time CHECK (end_time > start_time)
) ENGINE=InnoDB;

CREATE TABLE notifications (
  id      INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id INT UNSIGNED NOT NULL,
  slot_id INT UNSIGNED NULL,
  channel ENUM('email','sms','in_app') NOT NULL,
  sent_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY ix_notif_user (user_id, sent_at),
  KEY ix_notif_slot (slot_id),
  CONSTRAINT fk_notif_user FOREIGN KEY (user_id)
    REFERENCES users (id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_notif_slot FOREIGN KEY (slot_id)
    REFERENCES schedule_slots (id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB;

CREATE TABLE attendance (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  slot_id       INT UNSIGNED NOT NULL,
  qr_token      VARCHAR(64) NOT NULL,
  checked_in_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY ix_att_slot (slot_id, checked_in_at),
  KEY ix_att_token (qr_token),
  CONSTRAINT fk_att_slot FOREIGN KEY (slot_id)
    REFERENCES schedule_slots (id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

CREATE TABLE audit_log (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id    INT UNSIGNED NULL,
  slot_id    INT UNSIGNED NOT NULL,
  action     VARCHAR(255) NOT NULL,
  changed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY ix_audit_slot (slot_id, changed_at),
  KEY ix_audit_user (user_id),
  CONSTRAINT fk_audit_user FOREIGN KEY (user_id)
    REFERENCES users (id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB;

DELIMITER $$

CREATE PROCEDURE sp_validate_slot(
  IN p_id INT UNSIGNED, IN p_section_id INT UNSIGNED, IN p_term_id INT UNSIGNED,
  IN p_faculty_id INT UNSIGNED, IN p_room_id INT UNSIGNED, IN p_day VARCHAR(3),
  IN p_start TIME, IN p_end TIME, IN p_status VARCHAR(20))
BEGIN
  DECLARE v_sec_term INT UNSIGNED;
  DECLARE v_sec_fac  INT UNSIGNED;
  DECLARE v_enroll   SMALLINT UNSIGNED;
  DECLARE v_req_type VARCHAR(20);
  DECLARE v_cap      SMALLINT UNSIGNED;
  DECLARE v_rtype    VARCHAR(20);

  IF p_status <> 'cancelled' AND p_end > p_start THEN
    SELECT se.term_id, se.faculty_id, se.enrollment, su.required_room_type
      INTO v_sec_term, v_sec_fac, v_enroll, v_req_type
      FROM sections se JOIN subjects su ON su.id = se.subject_id
     WHERE se.id = p_section_id;
    SELECT capacity, room_type INTO v_cap, v_rtype FROM rooms WHERE id = p_room_id;

    IF v_sec_term IS NULL OR v_cap IS NULL THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Section or room does not exist.';
    END IF;
    IF v_sec_term <> p_term_id THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Slot term does not match the section term.';
    END IF;
    IF v_sec_fac <> p_faculty_id THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Slot teacher does not match the section teacher.';
    END IF;
    IF v_enroll > v_cap THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Room too small: enrollment exceeds room capacity.';
    END IF;
    IF v_req_type <> v_rtype THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Wrong room type for this subject.';
    END IF;

    IF EXISTS (SELECT 1 FROM schedule_slots WHERE id <> p_id AND term_id = p_term_id
               AND room_id = p_room_id AND day = p_day AND status <> 'cancelled'
               AND start_time < p_end AND end_time > p_start) THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Room is already booked at an overlapping time.';
    END IF;
    IF EXISTS (SELECT 1 FROM schedule_slots WHERE id <> p_id AND term_id = p_term_id
               AND faculty_id = p_faculty_id AND day = p_day AND status <> 'cancelled'
               AND start_time < p_end AND end_time > p_start) THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Teacher already has a class at an overlapping time.';
    END IF;
    IF EXISTS (SELECT 1 FROM schedule_slots WHERE id <> p_id AND term_id = p_term_id
               AND section_id = p_section_id AND day = p_day AND status <> 'cancelled'
               AND start_time < p_end AND end_time > p_start) THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Section already meets at an overlapping time.';
    END IF;
    IF EXISTS (SELECT 1 FROM room_blocks WHERE room_id = p_room_id AND day = p_day
               AND start_time < p_end AND end_time > p_start) THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Room is blocked (maintenance or reserved) at this time.';
    END IF;
  END IF;
END$$

CREATE TRIGGER trg_slots_bi BEFORE INSERT ON schedule_slots FOR EACH ROW
BEGIN
  CALL sp_validate_slot(0, NEW.section_id, NEW.term_id, NEW.faculty_id, NEW.room_id,
                        NEW.day, NEW.start_time, NEW.end_time, NEW.status);
END$$

CREATE TRIGGER trg_slots_bu BEFORE UPDATE ON schedule_slots FOR EACH ROW
BEGIN

  IF OLD.is_locked = 1 AND NEW.is_locked = 1 AND
     (NOT (OLD.room_id <=> NEW.room_id) OR NOT (OLD.faculty_id <=> NEW.faculty_id) OR
      NOT (OLD.section_id <=> NEW.section_id) OR OLD.day <> NEW.day OR
      OLD.start_time <> NEW.start_time OR OLD.end_time <> NEW.end_time) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Slot is locked: unlock it before changing it.';
  END IF;
  CALL sp_validate_slot(OLD.id, NEW.section_id, NEW.term_id, NEW.faculty_id, NEW.room_id,
                        NEW.day, NEW.start_time, NEW.end_time, NEW.status);
END$$

CREATE TRIGGER trg_slots_bd BEFORE DELETE ON schedule_slots FOR EACH ROW
BEGIN
  IF OLD.is_locked = 1 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Slot is locked: unlock it before deleting it.';
  END IF;
END$$

CREATE TRIGGER trg_slots_ai AFTER INSERT ON schedule_slots FOR EACH ROW
BEGIN
  INSERT INTO audit_log (user_id, slot_id, action)
  VALUES (@app_user_id, NEW.id, 'INSERT');
END$$

CREATE TRIGGER trg_slots_au AFTER UPDATE ON schedule_slots FOR EACH ROW
BEGIN
  INSERT INTO audit_log (user_id, slot_id, action)
  VALUES (@app_user_id, NEW.id, CONCAT('UPDATE: ', CONCAT_WS('; ',
    IF(NOT (OLD.room_id <=> NEW.room_id), CONCAT('room ', OLD.room_id, '->', NEW.room_id), NULL),
    IF(NOT (OLD.faculty_id <=> NEW.faculty_id), CONCAT('teacher ', OLD.faculty_id, '->', NEW.faculty_id), NULL),
    IF(OLD.day <> NEW.day, CONCAT('day ', OLD.day, '->', NEW.day), NULL),
    IF(OLD.start_time <> NEW.start_time OR OLD.end_time <> NEW.end_time,
       CONCAT('time ', OLD.start_time, '-', OLD.end_time, '->', NEW.start_time, '-', NEW.end_time), NULL),
    IF(OLD.status <> NEW.status, CONCAT('status ', OLD.status, '->', NEW.status), NULL),
    IF(OLD.is_locked <> NEW.is_locked, CONCAT('locked ', OLD.is_locked, '->', NEW.is_locked), NULL))));
END$$

CREATE TRIGGER trg_slots_ad AFTER DELETE ON schedule_slots FOR EACH ROW
BEGIN
  INSERT INTO audit_log (user_id, slot_id, action)
  VALUES (@app_user_id, OLD.id, 'DELETE');
END$$

CREATE PROCEDURE sp_check_load(
  IN p_section_id INT UNSIGNED, IN p_faculty_id INT UNSIGNED,
  IN p_term_id INT UNSIGNED, IN p_subject_id INT UNSIGNED)
BEGIN
  DECLARE v_max   TINYINT UNSIGNED;
  DECLARE v_other INT;
  DECLARE v_new   INT;
  SELECT max_units_per_week INTO v_max FROM faculty WHERE id = p_faculty_id;
  SELECT units INTO v_new FROM subjects WHERE id = p_subject_id;
  SELECT COALESCE(SUM(su.units), 0) INTO v_other
    FROM sections se JOIN subjects su ON su.id = se.subject_id
   WHERE se.faculty_id = p_faculty_id AND se.term_id = p_term_id AND se.id <> p_section_id;
  IF v_max IS NOT NULL AND v_new IS NOT NULL AND v_other + v_new > v_max THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Teacher load would exceed max_units_per_week.';
  END IF;
END$$

CREATE TRIGGER trg_sections_bi BEFORE INSERT ON sections FOR EACH ROW
BEGIN
  CALL sp_check_load(0, NEW.faculty_id, NEW.term_id, NEW.subject_id);
END$$

CREATE TRIGGER trg_sections_bu BEFORE UPDATE ON sections FOR EACH ROW
BEGIN
  CALL sp_check_load(OLD.id, NEW.faculty_id, NEW.term_id, NEW.subject_id);
  IF EXISTS (SELECT 1 FROM schedule_slots sl JOIN rooms r ON r.id = sl.room_id
              WHERE sl.section_id = OLD.id AND sl.status <> 'cancelled'
                AND r.capacity < NEW.enrollment) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Enrollment exceeds the capacity of an assigned room.';
  END IF;
END$$

CREATE TRIGGER trg_sections_au AFTER UPDATE ON sections FOR EACH ROW
BEGIN
  IF NEW.faculty_id <> OLD.faculty_id THEN
    UPDATE schedule_slots SET faculty_id = NEW.faculty_id WHERE section_id = NEW.id;
  END IF;
END$$

DELIMITER ;

CREATE VIEW v_master_timetable AS
SELECT t.name AS term, sl.id AS slot_id, sl.day, sl.start_time, sl.end_time,
       su.code AS subject_code, su.title AS subject_title, se.section_name,
       u.email AS teacher_email, r.name AS room, sl.status, sl.is_locked
  FROM schedule_slots sl
  JOIN terms t     ON t.id  = sl.term_id
  JOIN sections se ON se.id = sl.section_id
  JOIN subjects su ON su.id = se.subject_id
  JOIN faculty f   ON f.id  = sl.faculty_id
  JOIN users u     ON u.id  = f.user_id
  JOIN rooms r     ON r.id  = sl.room_id
 WHERE sl.status <> 'cancelled';

CREATE VIEW v_room_utilization AS
SELECT t.name AS term, r.name AS room, r.room_type, r.capacity,
       COALESCE(ROUND(SUM(TIME_TO_SEC(TIMEDIFF(sl.end_time, sl.start_time)) / 3600), 1), 0) AS hours_booked
  FROM rooms r
  CROSS JOIN terms t
  LEFT JOIN schedule_slots sl
         ON sl.room_id = r.id AND sl.term_id = t.id AND sl.status <> 'cancelled'
 GROUP BY t.id, t.name, r.id, r.name, r.room_type, r.capacity;

CREATE VIEW v_faculty_load AS
SELECT t.name AS term, f.id AS faculty_id, u.email AS teacher_email,
       f.max_units_per_week, COALESCE(SUM(su.units), 0) AS assigned_units
  FROM faculty f
  JOIN users u ON u.id = f.user_id
  CROSS JOIN terms t
  LEFT JOIN sections se ON se.faculty_id = f.id AND se.term_id = t.id
  LEFT JOIN subjects su ON su.id = se.subject_id
 GROUP BY t.id, t.name, f.id, u.email, f.max_units_per_week;

SET @app_user_id = 1;

INSERT INTO users (email, password_hash, role) VALUES
 ('registrar@ces.sample.edu', '$2y$10$sampleHashForDemoOnlyDoNotUse000000000000000000000001', 'admin'),
 ('head.it@ces.sample.edu',   '$2y$10$sampleHashForDemoOnlyDoNotUse000000000000000000000002', 'dept_head'),
 ('reyes@ces.sample.edu',     '$2y$10$sampleHashForDemoOnlyDoNotUse000000000000000000000003', 'faculty'),
 ('santos@ces.sample.edu',    '$2y$10$sampleHashForDemoOnlyDoNotUse000000000000000000000004', 'faculty'),
 ('cruz@ces.sample.edu',      '$2y$10$sampleHashForDemoOnlyDoNotUse000000000000000000000005', 'faculty');

INSERT INTO terms (name, submission_deadline) VALUES
 ('1st Semester AY 2026-2027', '2026-06-30');

INSERT INTO faculty (user_id, department, max_units_per_week) VALUES
 (3, 'Information Technology', 6),
 (4, 'Information Technology', 12),
 (5, 'Information Technology', 12);

INSERT INTO faculty_availability (faculty_id, term_id, day, start_time, end_time, preference_rank) VALUES
 (1, 1, 'Mon', '08:00', '12:00', 1),
 (1, 1, 'Wed', '08:00', '12:00', 2),
 (1, 1, 'Fri', '08:00', '12:00', 3),
 (2, 1, 'Tue', '08:00', '17:00', 1),
 (2, 1, 'Thu', '08:00', '17:00', 2),
 (3, 1, 'Wed', '13:00', '17:00', 1),
 (3, 1, 'Sat', '08:00', '12:00', 2);

INSERT INTO subjects (code, title, units, required_room_type) VALUES
 ('IT101',  'Introduction to Computing',        3, 'lecture'),
 ('IT102',  'Computer Programming 1',           3, 'computer_lab'),
 ('IT103',  'Database Systems',                 3, 'computer_lab'),
 ('IT104',  'Networking Fundamentals',          3, 'computer_lab'),
 ('GE101',  'Science, Technology and Society',  3, 'lecture'),
 ('SCI101', 'Natural Science Laboratory',       2, 'science_lab');

INSERT INTO rooms (name, capacity, room_type, equipment) VALUES
 ('R101', 45, 'lecture',      'Projector'),
 ('R102', 35, 'lecture',      'Projector, whiteboard'),
 ('LAB1', 35, 'computer_lab', '35 desktop PCs, projector'),
 ('LAB2', 30, 'computer_lab', '30 desktop PCs, router rack'),
 ('SCI1', 30, 'science_lab',  'Lab benches, fume hood');

INSERT INTO room_blocks (room_id, day, start_time, end_time, reason) VALUES
 (4, 'Fri', '13:00', '17:00', 'Scheduled maintenance'),
 (1, 'Mon', '12:00', '13:00', 'Faculty meeting');

INSERT INTO sections (subject_id, term_id, faculty_id, section_name, enrollment) VALUES
 (1, 1, 1, 'BSIT-1A', 40),
 (2, 1, 2, 'BSIT-1A', 32),
 (3, 1, 2, 'BSIT-2A', 30),
 (4, 1, 3, 'BSIT-3A', 28),
 (5, 1, 1, 'BSIT-1A', 38),
 (6, 1, 3, 'BSIT-1A', 28);

INSERT INTO schedule_slots (section_id, term_id, faculty_id, room_id, day, start_time, end_time, status) VALUES
 (1, 1, 1, 1, 'Mon', '08:00', '09:30', 'draft'),
 (1, 1, 1, 1, 'Wed', '08:00', '09:30', 'draft'),
 (2, 1, 2, 3, 'Tue', '09:00', '12:00', 'draft'),
 (3, 1, 2, 4, 'Thu', '13:00', '16:00', 'draft'),
 (4, 1, 3, 3, 'Wed', '13:00', '16:00', 'draft'),
 (5, 1, 1, 1, 'Fri', '10:00', '11:30', 'draft'),
 (6, 1, 3, 5, 'Sat', '08:00', '10:00', 'draft');

INSERT INTO notifications (user_id, slot_id, channel) VALUES
 (3, NULL, 'email'),
 (3, 1,    'in_app');
