# clinic-portal

## 概要

クリニック向け業務ポータル SaaS。
マルチテナント構成でクリニックごとにデータを完全分離。

## 技術スタック

- **Frontend**: Next.js 14（App Router）
- **DB/Auth**: Supabase（PostgreSQL + RLS）
- **決済**: Stripe
- **Styling**: Tailwind CSS
- **Hosting**: Vercel（→ 将来的にシンセルサーバーへ移行検討）

## モジュール構成

| モジュール | パス | 状態 |
|----------|------|------|
| 認証・テナント | /auth, /app | 開発中 |
| 勤怠管理 | /app/attendance | 開発中 |
| 小口現金 | /app/petty-cash | 未着手 |
| 在庫管理 | /app/inventory | 未着手 |
| 人事評価 | /app/evaluation | 未着手 |
| 売上管理 | /app/sales | 未着手 |
| 収納庫 | /app/storage | 未着手 |

## 環境変数

`credentials/CREDENTIALS` の以下を参照:
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `STRIPE_SECRET_KEY`
- `STRIPE_PUBLISHABLE_KEY`

## 開発ルール

- 共通ルールは `../.claude/rules/` を参照
- DBスキーマ変更は `supabase/schema.sql` を更新してから実施
- RLSは必ず有効にする。`clinic_id` によるデータ分離を徹底
- 打刻はスマホ・PC両対応（レスポンシブ必須）

## βテスト施設

- 船井政希先生クリニック
- 両国クリニック（外来）
