# -*- coding: utf-8 -*-
"""
初期データセットアップスクリプト
クリニックと管理者ユーザーをSupabaseに登録する
"""
import urllib.request
import urllib.error
import json
import sys

SUPABASE_URL = "https://fpgnejmqyphggxxwwfgs.supabase.co"
ANON_KEY = "sb_publishable_hilWhRmbY1hZ8GYsNyAHSw_12AmQnBK"

# ===== ここを入力してください =====
CLINIC_NAME = "Dr.forceクリニック"
YOUR_NAME = "船井 政希"
YOUR_EMAIL = "ここにログインに使ったメールアドレスを入力"  # ← 変更
YOUR_PASSWORD = "ここにパスワードを入力"  # ← 変更
# ==================================

def request(method, path, data=None, token=None):
    url = SUPABASE_URL + path
    body = json.dumps(data).encode("utf-8") if data else None
    headers = {
        "Content-Type": "application/json",
        "apikey": ANON_KEY,
    }
    if token:
        headers["Authorization"] = f"Bearer {token}"
    else:
        headers["Authorization"] = f"Bearer {ANON_KEY}"

    req = urllib.request.Request(url, data=body, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req) as res:
            return json.loads(res.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        print(f"エラー {e.code}: {e.read().decode('utf-8')}")
        return None

def main():
    print("=== クリニック業務ポータル 初期セットアップ ===\n")

    # 1. ログイン
    print("1. ログイン中...")
    login_res = request("POST", "/auth/v1/token?grant_type=password", {
        "email": YOUR_EMAIL,
        "password": YOUR_PASSWORD,
    })
    if not login_res or "access_token" not in login_res:
        print("ログイン失敗。メールアドレスとパスワードを確認してください。")
        sys.exit(1)

    token = login_res["access_token"]
    user_id = login_res["user"]["id"]
    print(f"   ✅ ログイン成功 (user_id: {user_id[:8]}...)\n")

    # 2. クリニック作成
    print("2. クリニック作成中...")
    clinic_res = request("POST", "/rest/v1/clinics", {
        "name": CLINIC_NAME,
        "slug": "drforce-clinic",
        "plan": "standard",
        "is_active": True,
    }, token)

    if clinic_res is None:
        print("クリニック作成失敗。")
        sys.exit(1)

    # クリニックIDを取得
    clinic_list = request("GET", f"/rest/v1/clinics?slug=eq.drforce-clinic&select=id,name", token)
    if not clinic_list:
        print("クリニック取得失敗。")
        sys.exit(1)

    clinic_id = clinic_list[0]["id"]
    print(f"   ✅ クリニック作成成功: {CLINIC_NAME}\n")

    # 3. ユーザー登録
    print("3. ユーザー登録中...")
    user_res = request("POST", "/rest/v1/users", {
        "id": user_id,
        "clinic_id": clinic_id,
        "name": YOUR_NAME,
        "role": "owner",
        "job_type": "office",
        "grade": "G4",
        "grade_number": 1,
    }, token)

    if user_res is None:
        print("ユーザー登録失敗。")
        sys.exit(1)

    print(f"   ✅ ユーザー登録成功: {YOUR_NAME}\n")
    print("=" * 40)
    print("✅ セットアップ完了！")
    print("ブラウザで http://localhost:3000/dashboard を開いてください。")

if __name__ == "__main__":
    main()
