-- ============================================================
-- 自由診療予約管理
-- ============================================================
CREATE TABLE IF NOT EXISTS reservations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id UUID NOT NULL REFERENCES clinics(id),
  patient_name TEXT NOT NULL,
  patient_kana TEXT,
  patient_phone TEXT,
  patient_email TEXT,
  treatment_type TEXT NOT NULL,   -- 治療種別
  doctor_name TEXT,               -- 担当医師
  reserved_date DATE NOT NULL,
  reserved_time TIME NOT NULL,
  duration_minutes INTEGER DEFAULT 30,
  status TEXT NOT NULL DEFAULT 'confirmed',  -- confirmed / cancelled / completed / no_show
  note TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- RLS
ALTER TABLE reservations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "clinic_isolation" ON reservations
  USING (clinic_id = get_my_clinic_id())
  WITH CHECK (clinic_id = get_my_clinic_id());

-- インデックス
CREATE INDEX IF NOT EXISTS reservations_clinic_date ON reservations(clinic_id, reserved_date);
