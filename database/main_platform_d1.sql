CREATE TABLE IF NOT EXISTS users (
  uid TEXT PRIMARY KEY,
  email TEXT UNIQUE,
  full_name TEXT,
  avatar_key TEXT,
  avatar_url TEXT,
  college_id TEXT,
  college_name TEXT,
  stream_id TEXT,
  stream_name TEXT,
  branch_id TEXT,
  branch_name TEXT,
  semester TEXT,
  xp INTEGER NOT NULL DEFAULT 0,
  streak INTEGER NOT NULL DEFAULT 0,
  uploads INTEGER NOT NULL DEFAULT 0,
  focusminutes INTEGER NOT NULL DEFAULT 0,
  referral_count INTEGER NOT NULL DEFAULT 0,
  referral_points INTEGER NOT NULL DEFAULT 0,
  coding_xp INTEGER NOT NULL DEFAULT 0,
  coding_streak INTEGER NOT NULL DEFAULT 0,
  referral_code TEXT,
  role TEXT NOT NULL DEFAULT 'student',
  plan_id TEXT NOT NULL DEFAULT 'free',
  plan_status TEXT NOT NULL DEFAULT 'active',
  plan_expiry TEXT,
  ai_coach_count INTEGER NOT NULL DEFAULT 0,
  ai_coach_last_reset TEXT,
  model_papers_count INTEGER NOT NULL DEFAULT 0,
  model_papers_last_reset TEXT,
  ai_summary_count INTEGER NOT NULL DEFAULT 0,
  ai_summary_last_reset TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_plan ON users(plan_id, plan_expiry);
CREATE INDEX IF NOT EXISTS idx_users_xp ON users(xp DESC);
CREATE INDEX IF NOT EXISTS idx_users_college ON users(college_id, branch_id);

CREATE TABLE IF NOT EXISTS payment_logs (
  id TEXT PRIMARY KEY,
  firebase_uid TEXT NOT NULL,
  user_name TEXT,
  user_email TEXT,
  razorpay_order_id TEXT NOT NULL,
  razorpay_payment_id TEXT NOT NULL,
  plan_id TEXT NOT NULL,
  amount_paid INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_payment_logs_uid ON payment_logs(firebase_uid, created_at DESC);

CREATE TABLE IF NOT EXISTS user_subscriptions (
  id TEXT PRIMARY KEY,
  uid TEXT NOT NULL,
  plan_tier TEXT NOT NULL,
  duration_days INTEGER NOT NULL,
  starts_at TEXT NOT NULL,
  ends_at TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'razorpay',
  payment_id TEXT,
  coupon_code TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_user_subs_uid_status ON user_subscriptions(uid, status, ends_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_user_subs_payment_id ON user_subscriptions(payment_id) WHERE payment_id IS NOT NULL AND payment_id != '';

CREATE TABLE IF NOT EXISTS pricing_config (
  id INTEGER PRIMARY KEY,
  plans TEXT,
  coupons TEXT
);

CREATE TABLE IF NOT EXISTS co_admins (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  college_id TEXT NOT NULL,
  college_name TEXT NOT NULL,
  branch_id TEXT,
  branch_name TEXT,
  academic_branch_id TEXT,
  academic_stream_id TEXT,
  assigned_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS referral_visits (
  id TEXT PRIMARY KEY,
  referral_code TEXT,
  referrer_uid TEXT,
  visitor_id TEXT,
  visitor_email TEXT,
  converted INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_referral_visits_referrer ON referral_visits(referrer_uid);

CREATE TABLE IF NOT EXISTS notes (
  id TEXT PRIMARY KEY,
  status TEXT NOT NULL DEFAULT 'pending',
  title TEXT NOT NULL,
  type TEXT,
  description TEXT,
  subject_id TEXT,
  subject_name TEXT,
  college_id TEXT,
  stream_id TEXT,
  stream_key TEXT,
  branch_id TEXT,
  semester TEXT,
  unit TEXT,
  uploader_uid TEXT,
  uploader_name TEXT,
  uploader_email TEXT,
  r2_key TEXT,
  legacy_file_url TEXT,
  file_size INTEGER,
  allow_download INTEGER NOT NULL DEFAULT 1,
  views INTEGER NOT NULL DEFAULT 0,
  downloads INTEGER NOT NULL DEFAULT 0,
  likes INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_notes_status_college ON notes(status, college_id, branch_id, semester);
CREATE INDEX IF NOT EXISTS idx_notes_uploader ON notes(uploader_uid, status);
CREATE INDEX IF NOT EXISTS idx_notes_subject ON notes(subject_id, status);

CREATE TABLE IF NOT EXISTS colleges (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  logo TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  is_active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS academic_streams (
  id TEXT PRIMARY KEY,
  college_id TEXT NOT NULL,
  stream_key TEXT NOT NULL,
  name TEXT NOT NULL,
  icon TEXT NOT NULL DEFAULT '🎓',
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (college_id, stream_key)
);
CREATE INDEX IF NOT EXISTS idx_streams_college ON academic_streams(college_id, is_active);

CREATE TABLE IF NOT EXISTS academic_branches (
  id TEXT PRIMARY KEY,
  stream_id TEXT,
  college_id TEXT NOT NULL,
  branch_key TEXT NOT NULL,
  name TEXT NOT NULL,
  icon TEXT NOT NULL DEFAULT '💻',
  sort_order INTEGER NOT NULL DEFAULT 0,
  total_semesters INTEGER NOT NULL DEFAULT 8,
  is_active INTEGER NOT NULL DEFAULT 1,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (stream_id, branch_key)
);
CREATE INDEX IF NOT EXISTS idx_branches_college ON academic_branches(college_id, is_active);

CREATE TABLE IF NOT EXISTS college_subjects (
  id TEXT PRIMARY KEY,
  college_id TEXT NOT NULL,
  stream_key TEXT,
  branch_id TEXT,
  semester TEXT,
  subject_name TEXT NOT NULL,
  subject_code TEXT,
  description TEXT,
  syllabus TEXT,
  created_by TEXT,
  icon TEXT,
  academic_stream_id TEXT,
  academic_branch_id TEXT,
  credits INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_subjects_lookup ON college_subjects(college_id, stream_key, branch_id, semester);

CREATE TABLE IF NOT EXISTS exam_timetable (
  id TEXT PRIMARY KEY,
  college TEXT,
  branch TEXT,
  semester TEXT,
  subject TEXT,
  exam_date TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_timetable_college ON exam_timetable(college, branch, semester);

CREATE TABLE IF NOT EXISTS global_stream_templates (
  id TEXT PRIMARY KEY,
  stream_key TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  icon TEXT NOT NULL DEFAULT '🎓',
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS global_branch_templates (
  id TEXT PRIMARY KEY,
  stream_template_id TEXT,
  branch_key TEXT NOT NULL,
  name TEXT NOT NULL,
  icon TEXT NOT NULL DEFAULT '💻',
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (stream_template_id, branch_key)
);

CREATE TABLE IF NOT EXISTS student_reviews (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  photo TEXT,
  email TEXT,
  branch TEXT,
  rating REAL NOT NULL DEFAULT 5.0,
  review TEXT NOT NULL,
  likes INTEGER NOT NULL DEFAULT 0,
  verified INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS dashboard_stats (
  id INTEGER PRIMARY KEY,
  students TEXT,
  views TEXT,
  downloads TEXT,
  resources TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS generated_papers (
  id TEXT PRIMARY KEY,
  subject_id TEXT,
  subject_name TEXT,
  exam_type TEXT,
  content TEXT,
  generated_by TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_gen_papers_lookup ON generated_papers(subject_name, exam_type);
