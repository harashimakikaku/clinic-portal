-- ============================================================
-- クリニック業務ポータル Supabase スキーマ
-- ゆうゆうシステム（Dr.force人事評価）対応版
-- ============================================================

-- テナント（クリニック）テーブル
CREATE TABLE clinics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  plan TEXT NOT NULL DEFAULT 'standard',
  stripe_customer_id TEXT,
  stripe_subscription_id TEXT,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- ユーザーテーブル
CREATE TABLE users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  clinic_id UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'staff',       -- owner / manager / staff
  job_type TEXT NOT NULL DEFAULT 'staff',   -- doctor / nurse / office / staff
  grade TEXT,                               -- G1 / G2 / G3 / G4 / G5
  grade_number INTEGER DEFAULT 1,           -- 号俸（1〜10）
  created_at TIMESTAMPTZ DEFAULT now()
);

-- ============================================================
-- 勤怠管理
-- ============================================================
CREATE TABLE attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id UUID NOT NULL REFERENCES clinics(id),
  user_id UUID NOT NULL REFERENCES users(id),
  date DATE NOT NULL,
  clock_in TIMESTAMPTZ,
  clock_out TIMESTAMPTZ,
  break_minutes INTEGER DEFAULT 60,
  overtime_minutes INTEGER GENERATED ALWAYS AS (
    CASE
      WHEN clock_out IS NOT NULL AND clock_in IS NOT NULL THEN
        GREATEST(0, EXTRACT(EPOCH FROM (clock_out - clock_in))::INTEGER / 60 - break_minutes - 480)
      ELSE 0
    END
  ) STORED,
  note TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(clinic_id, user_id, date)
);

-- 勤怠設定（残業アラート）
CREATE TABLE attendance_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id UUID NOT NULL REFERENCES clinics(id) UNIQUE,
  monthly_overtime_limit INTEGER DEFAULT 40,  -- 時間
  work_start_time TIME DEFAULT '09:00',
  work_end_time TIME DEFAULT '18:00',
  break_minutes INTEGER DEFAULT 60
);

-- ============================================================
-- 小口現金
-- ============================================================
CREATE TABLE petty_cash (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id UUID NOT NULL REFERENCES clinics(id),
  date DATE NOT NULL,
  type TEXT NOT NULL,         -- income / expense
  amount INTEGER NOT NULL,
  category TEXT,
  description TEXT NOT NULL,
  receipt_url TEXT,
  recorded_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE petty_cash_closing (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id UUID NOT NULL REFERENCES clinics(id),
  year INTEGER NOT NULL,
  month INTEGER NOT NULL,
  opening_balance INTEGER NOT NULL DEFAULT 0,
  closing_balance INTEGER NOT NULL DEFAULT 0,
  is_closed BOOLEAN DEFAULT false,
  closed_by UUID REFERENCES users(id),
  closed_at TIMESTAMPTZ,
  UNIQUE(clinic_id, year, month)
);

-- ============================================================
-- 在庫管理
-- ============================================================
CREATE TABLE inventory_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id UUID NOT NULL REFERENCES clinics(id),
  name TEXT NOT NULL,
  category TEXT,
  unit TEXT DEFAULT '個',
  stock_quantity INTEGER NOT NULL DEFAULT 0,
  reorder_threshold INTEGER DEFAULT 5,
  location TEXT,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE inventory_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id UUID NOT NULL REFERENCES clinics(id),
  item_id UUID NOT NULL REFERENCES inventory_items(id),
  type TEXT NOT NULL,         -- in / out / adjust
  quantity INTEGER NOT NULL,
  expiry_date DATE,
  note TEXT,
  recorded_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ DEFAULT now()
);

-- ============================================================
-- 人事評価（ゆうゆうシステム対応）
-- ============================================================

-- 評価テンプレート（クリニックごとにカスタマイズ可能）
-- ゆうゆうシステムのデフォルトデータで初期化
CREATE TABLE eval_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id UUID NOT NULL REFERENCES clinics(id),
  name TEXT NOT NULL,         -- 「2026年度上期評価」等
  period TEXT NOT NULL,       -- upper / lower（上半期/下半期）
  year INTEGER NOT NULL,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 評価項目マスタ（360度・実務・MBOの3柱）
-- clinic_id = NULL は全クリニック共通のデフォルト項目
CREATE TABLE eval_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id UUID REFERENCES clinics(id),
  pillar TEXT NOT NULL,       -- team360 / performance / mbo
  job_type TEXT,              -- doctor / nurse / office / all（共通）
  category TEXT,              -- 「連携・チームワーク」等
  item_text TEXT NOT NULL,
  max_score INTEGER DEFAULT 5,
  sort_order INTEGER DEFAULT 0
);

-- MBO目標設定
CREATE TABLE mbo_goals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id UUID NOT NULL REFERENCES clinics(id),
  template_id UUID NOT NULL REFERENCES eval_templates(id),
  user_id UUID NOT NULL REFERENCES users(id),
  theme TEXT NOT NULL,                    -- 目標テーマ
  action_plan TEXT,                       -- 具体的な行動計画
  before_value TEXT,                      -- 現状数値
  target_value TEXT,                      -- 目標数値
  actual_value TEXT,                      -- 実績数値（期末）
  achievement_rate INTEGER,               -- 達成率（%）
  self_reflection TEXT,                   -- 本人所感
  manager_comment TEXT,                   -- 上司コメント
  manager_approval_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 360度評価スコア（匿名アンケート）
CREATE TABLE eval_360_scores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id UUID NOT NULL REFERENCES clinics(id),
  template_id UUID NOT NULL REFERENCES eval_templates(id),
  target_user_id UUID NOT NULL REFERENCES users(id),
  evaluator_id UUID NOT NULL REFERENCES users(id),
  item_id UUID NOT NULL REFERENCES eval_items(id),
  score INTEGER NOT NULL CHECK (score BETWEEN 1 AND 5),
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(template_id, target_user_id, evaluator_id, item_id)
);

-- 実務評価スコア（上司が記入）
CREATE TABLE eval_performance_scores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id UUID NOT NULL REFERENCES clinics(id),
  template_id UUID NOT NULL REFERENCES eval_templates(id),
  target_user_id UUID NOT NULL REFERENCES users(id),
  evaluator_id UUID NOT NULL REFERENCES users(id),  -- 上司ID
  item_id UUID NOT NULL REFERENCES eval_items(id),
  score INTEGER NOT NULL CHECK (score BETWEEN 1 AND 5),
  comment TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(template_id, target_user_id, item_id)
);

-- 総合評価サマリ（半期ごと・スタッフごと）
-- スコアは自動計算 or 手動確定
CREATE TABLE eval_summary (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id UUID NOT NULL REFERENCES clinics(id),
  template_id UUID NOT NULL REFERENCES eval_templates(id),
  user_id UUID NOT NULL REFERENCES users(id),
  -- スコア内訳
  score_360 INTEGER DEFAULT 0,            -- ①360度（30点満点）
  score_performance INTEGER DEFAULT 0,    -- ②実務（40点満点）
  score_mbo INTEGER DEFAULT 0,            -- ③MBO（30点満点）
  total_score INTEGER DEFAULT 0,          -- 合計100点満点
  -- ランク判定
  rank TEXT,                              -- S / A / B / C / D
  is_critical_d BOOLEAN DEFAULT false,    -- D一発アウト該当
  critical_reason TEXT,
  -- 号俸変動
  grade_change INTEGER DEFAULT 0,         -- +4 / +2 / 0 / -4
  new_grade_number INTEGER,               -- 次期号俸
  -- 賞与
  bonus_addition INTEGER DEFAULT 0,       -- 加算賞与（円）
  -- 確定
  status TEXT DEFAULT 'draft',            -- draft / confirmed
  confirmed_by UUID REFERENCES users(id),
  confirmed_at TIMESTAMPTZ,
  feedback_note TEXT,                     -- フィードバック面談メモ
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(template_id, user_id)
);

-- 給与テーブル（号俸マスタ）
CREATE TABLE salary_table (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id UUID NOT NULL REFERENCES clinics(id),
  job_type TEXT NOT NULL,                 -- nurse / office / doctor
  grade TEXT NOT NULL,                    -- G1〜G5
  grade_number INTEGER NOT NULL,          -- 1〜10
  base_salary INTEGER NOT NULL,           -- 月額（円）/ 医師は時給
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(clinic_id, job_type, grade, grade_number)
);

-- ============================================================
-- 売上管理
-- ============================================================
-- 自費売上
CREATE TABLE sales_jifee (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id UUID NOT NULL REFERENCES clinics(id),
  date DATE NOT NULL,
  patient_name TEXT,
  item_name TEXT NOT NULL,
  amount INTEGER NOT NULL,
  payment_method TEXT,        -- cash / card / transfer
  invoice_number TEXT,
  receipt_issued BOOLEAN DEFAULT false,
  status TEXT DEFAULT 'unpaid', -- unpaid / paid
  paid_at DATE,
  note TEXT,
  recorded_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 月計表（保険診療概算）
CREATE TABLE sales_monthly (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id UUID NOT NULL REFERENCES clinics(id),
  year INTEGER NOT NULL,
  month INTEGER NOT NULL,
  new_patients INTEGER DEFAULT 0,
  revisit_patients INTEGER DEFAULT 0,
  total_patients INTEGER DEFAULT 0,
  insurance_points INTEGER DEFAULT 0,
  insurance_amount INTEGER DEFAULT 0,
  jifee_amount INTEGER DEFAULT 0,     -- sales_jifeeから自動集計
  total_amount INTEGER DEFAULT 0,
  note TEXT,
  updated_by UUID REFERENCES users(id),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(clinic_id, year, month)
);

-- ============================================================
-- 収納庫
-- ============================================================
CREATE TABLE storage_files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id UUID NOT NULL REFERENCES clinics(id),
  name TEXT NOT NULL,
  category TEXT,              -- 就業規則 / マニュアル / 契約書 等
  file_url TEXT NOT NULL,
  file_size INTEGER,
  uploaded_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ DEFAULT now()
);

-- ============================================================
-- RLS（行レベルセキュリティ）
-- ============================================================
ALTER TABLE clinics ENABLE ROW LEVEL SECURITY;
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE attendance_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE petty_cash ENABLE ROW LEVEL SECURITY;
ALTER TABLE petty_cash_closing ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE eval_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE eval_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE mbo_goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE eval_360_scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE eval_performance_scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE eval_summary ENABLE ROW LEVEL SECURITY;
ALTER TABLE salary_table ENABLE ROW LEVEL SECURITY;
ALTER TABLE sales_jifee ENABLE ROW LEVEL SECURITY;
ALTER TABLE sales_monthly ENABLE ROW LEVEL SECURITY;
ALTER TABLE storage_files ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION get_my_clinic_id()
RETURNS UUID AS $$
  SELECT clinic_id FROM users WHERE id = auth.uid()
$$ LANGUAGE SQL SECURITY DEFINER STABLE;

-- 全テーブル共通：自クリニックのデータのみアクセス可能
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'attendance','attendance_settings','petty_cash','petty_cash_closing',
    'inventory_items','inventory_transactions',
    'eval_templates','mbo_goals','eval_360_scores',
    'eval_performance_scores','eval_summary','salary_table',
    'sales_jifee','sales_monthly','storage_files'
  ] LOOP
    EXECUTE format(
      'CREATE POLICY clinic_isolation ON %I USING (clinic_id = get_my_clinic_id())', tbl
    );
  END LOOP;
END;
$$;

CREATE POLICY clinic_isolation ON users
  USING (clinic_id = get_my_clinic_id());

-- eval_items：自クリニック or 共通（NULL）どちらも参照可能
CREATE POLICY clinic_isolation ON eval_items
  USING (clinic_id IS NULL OR clinic_id = get_my_clinic_id());

-- ============================================================
-- ゆうゆうシステム デフォルト評価項目シード
-- （clinic_idはNULL = 全クリニック共通テンプレート）
-- ============================================================

-- ① 360度：チーム連携・マインド（全職種共通、30点満点 = 10項目×3点換算）
INSERT INTO eval_items (id, clinic_id, pillar, job_type, category, item_text, max_score, sort_order) VALUES
  (gen_random_uuid(), NULL, 'team360', 'all', 'チーム連携・マインド', '情報の即時共有：現場や電話での変化をチャットやカルテに即座に反映しているか', 5, 1),
  (gen_random_uuid(), NULL, 'team360', 'all', 'チーム連携・マインド', '多職種への敬意：相手の専門性を尊重し、丁寧な言葉遣いで接しているか', 5, 2),
  (gen_random_uuid(), NULL, 'team360', 'all', 'チーム連携・マインド', '感情の安定：忙しい時やトラブル時も感情的にならず冷静にコミュニケーションが取れるか', 5, 3),
  (gen_random_uuid(), NULL, 'team360', 'all', 'チーム連携・マインド', '相談への応答：他者からの質問や相談に嫌な顔をせず建設的に応じているか', 5, 4),
  (gen_random_uuid(), NULL, 'team360', 'all', 'チーム連携・マインド', '先回りサポート：次の担当者が困らないよう配慮があるか', 5, 5),
  (gen_random_uuid(), NULL, 'team360', 'all', 'チーム連携・マインド', 'ルールの遵守：クリニックで決めた運用ルールや期限を正しく守っているか', 5, 6),
  (gen_random_uuid(), NULL, 'team360', 'all', 'チーム連携・マインド', '当事者意識：ミスや課題が起きた際、他人事にせず自ら解決に協力する姿勢があるか', 5, 7),
  (gen_random_uuid(), NULL, 'team360', 'all', 'チーム連携・マインド', '柔軟な対応：急なルート変更や緊急対応に不満を言わず柔軟に動けているか', 5, 8),
  (gen_random_uuid(), NULL, 'team360', 'all', 'チーム連携・マインド', '身だしなみ・マナー：医療従事者として適切な清潔感・マナーがあるか', 5, 9),
  (gen_random_uuid(), NULL, 'team360', 'all', 'チーム連携・マインド', '信頼感：「この人と一緒に働きたい」と感じるか', 5, 10);

-- ② 実務評価：医師（8項目×5点＝40点）
INSERT INTO eval_items (id, clinic_id, pillar, job_type, category, item_text, max_score, sort_order) VALUES
  (gen_random_uuid(), NULL, 'performance', 'doctor', '臨床接遇とリーダーシップ', '家族への寄り添い：患者・家族の不安を汲み取り安心感を与える診察ができているか', 5, 1),
  (gen_random_uuid(), NULL, 'performance', 'doctor', '臨床接遇とリーダーシップ', '説明の分かりやすさ：専門用語を避け誰にでも伝わる納得感のある説明をしているか', 5, 2),
  (gen_random_uuid(), NULL, 'performance', 'doctor', '臨床接遇とリーダーシップ', '指示の明確性：看護師や事務が迷わず動けるよう方針や指示を明快に伝えているか', 5, 3),
  (gen_random_uuid(), NULL, 'performance', 'doctor', '実務正確性', '診療の質と接遇：患者・家族に不信感を与えず満足度の高い丁寧な診療を提供できているか', 5, 4),
  (gen_random_uuid(), NULL, 'performance', 'doctor', '実務正確性', '書類作成スピード：意見書・指示書・診断書等の必要書類を定める期限内に作成・提出しているか', 5, 5),
  (gen_random_uuid(), NULL, 'performance', 'doctor', '実務正確性', 'スタッフへの指導：看護師や事務からの報告を適切に受け止め的確な指示を出しているか', 5, 6),
  (gen_random_uuid(), NULL, 'performance', 'doctor', '実務正確性', '医療安全管理：ヒヤリハットの報告を怠らず医療事故を未然に防ぐ行動を自ら実践しているか', 5, 7),
  (gen_random_uuid(), NULL, 'performance', 'doctor', '実務正確性', '新規患者の受入：ケアマネ等からの新規受け入れ相談に前向きかつ迅速に可否判断を行っているか', 5, 8);

-- ② 実務評価：看護師（8項目×5点＝40点）
INSERT INTO eval_items (id, clinic_id, pillar, job_type, category, item_text, max_score, sort_order) VALUES
  (gen_random_uuid(), NULL, 'performance', 'nurse', '現場力・トリアージ', '的確な報告：現場の状況を冷静にアセスメントし医師が判断しやすい形で報告しているか', 5, 1),
  (gen_random_uuid(), NULL, 'performance', 'nurse', '現場力・トリアージ', '事務へのフィードバック：処置内容や変更事項を事務が算定に困らないよう漏れなく伝えているか', 5, 2),
  (gen_random_uuid(), NULL, 'performance', 'nurse', '現場力・トリアージ', '物品忘れゼロ：訪問前のダブルチェックを徹底し診療を停滞させる忘れ物を一切していないか', 5, 3),
  (gen_random_uuid(), NULL, 'performance', 'nurse', '現場力・トリアージ', '在庫・期限管理：薬剤や機材の期限切れや発注漏れによる欠品を完全に防いでいるか', 5, 4),
  (gen_random_uuid(), NULL, 'performance', 'nurse', '現場力・トリアージ', '現場判断の自律性：医師が不在の場でも適切な応急処置や家族対応を責任持って行えるか', 5, 5),
  (gen_random_uuid(), NULL, 'performance', 'nurse', '現場力・トリアージ', '手技の確実性：採血・ルート確保・カテーテル交換等の看護手技が迅速かつ正確であるか', 5, 6),
  (gen_random_uuid(), NULL, 'performance', 'nurse', '現場力・トリアージ', '算定情報の伝達：レセプトに必要な処置内容や使用物品の情報を漏れなく期限内に事務へ共有しているか', 5, 7),
  (gen_random_uuid(), NULL, 'performance', 'nurse', '現場力・トリアージ', '薬品管理ルール：麻薬・劇薬の取り扱いや感染対策のガイドラインを厳格に遵守しているか', 5, 8);

-- ② 実務評価：医療事務（8項目×5点＝40点）
INSERT INTO eval_items (id, clinic_id, pillar, job_type, category, item_text, max_score, sort_order) VALUES
  (gen_random_uuid(), NULL, 'performance', 'office', '調整力・電話接遇・管理', 'レセプトの完遂：外部に頼らず自力で正確なレセプト総括業務を期限内に完遂しているか', 5, 1),
  (gen_random_uuid(), NULL, 'performance', 'office', '調整力・電話接遇・管理', '算定漏れの防止：在宅医療の複雑な算定ルールを熟知し返戻率を目標値内に抑えているか', 5, 2),
  (gen_random_uuid(), NULL, 'performance', 'office', '調整力・電話接遇・管理', '厳格な現金管理：小口現金・レジ金・集金業務においてルールの逸脱や違算を一切出していないか', 5, 3),
  (gen_random_uuid(), NULL, 'performance', 'office', '調整力・電話接遇・管理', '書類・情報管理：同意書・保険証・公費受給者証等の重要書類管理に漏れや紛失が一切ないか', 5, 4),
  (gen_random_uuid(), NULL, 'performance', 'office', '調整力・電話接遇・管理', '利益を生む日程調整：新規依頼に対し医師の稼働効率を考慮した日程調整ができているか', 5, 5),
  (gen_random_uuid(), NULL, 'performance', 'office', '調整力・電話接遇・管理', '接遇・電話対応：クリニックの顔として施設やケアマネからの電話に迅速・丁寧かつ的確に応対しているか', 5, 6),
  (gen_random_uuid(), NULL, 'performance', 'office', '調整力・電話接遇・管理', '未収金の管理：未収金のチェックと督促業務をクリニックのルールに従い漏れなく実行しているか', 5, 7),
  (gen_random_uuid(), NULL, 'performance', 'office', '調整力・電話接遇・管理', '情報のハブ機能：外部からの重要情報を優先順位をつけて的確に現場スタッフへ繋いでいるか', 5, 8);
