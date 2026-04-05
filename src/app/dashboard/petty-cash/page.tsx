'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'

type PettyCashRecord = {
  id: string
  date: string
  type: 'income' | 'expense'
  amount: number
  category: string | null
  description: string
  receipt_url: string | null
  created_at: string
}

type ExpenseRequest = {
  id: string
  date: string
  applicant: string
  department: string
  purpose: string
  amount: number
  invoice_number: string | null
  has_receipt: boolean
  receipt_date: string | null
  status: 'pending' | 'approved' | 'rejected'
  admin_note: string | null
  request_type: 'expense' | 'advance'
  created_at: string
}

const PURPOSES = ['交通費', '事務消耗品', '医療消耗品', '雑費', 'その他']
const INITIAL_BALANCE = 100000
const ALERT_WARNING = 30000
const ALERT_DANGER = 10000

export default function PettyCashPage() {
  const [tab, setTab] = useState<'dashboard' | 'expense' | 'advance' | 'history'>('dashboard')
  const [records, setRecords] = useState<PettyCashRecord[]>([])
  const [requests, setRequests] = useState<ExpenseRequest[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [clinicId, setClinicId] = useState<string | null>(null)
  const [userId, setUserId] = useState<string | null>(null)
  const [userName, setUserName] = useState('')
  const supabase = createClient()

  const [form, setForm] = useState({
    date: new Date().toISOString().split('T')[0],
    type: 'expense' as 'income' | 'expense',
    amount: '',
    category: '交通費',
    description: '',
    has_receipt: true,
    invoice_number: '',
    receipt_date: new Date().toISOString().split('T')[0],
  })

  useEffect(() => { loadData() }, [])

  async function loadData() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    setUserId(user.id)
    const { data: u } = await supabase.from('users').select('clinic_id, name').eq('id', user.id).single()
    if (u) { setClinicId(u.clinic_id); setUserName(u.name) }

    const firstDay = new Date(); firstDay.setDate(1)
    const { data } = await supabase.from('petty_cash').select('*')
      .gte('date', firstDay.toISOString().split('T')[0])
      .order('date', { ascending: false }).order('created_at', { ascending: false })
    if (data) setRecords(data)
    setLoading(false)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!clinicId || !userId) return

    await supabase.from('petty_cash').insert({
      clinic_id: clinicId, recorded_by: userId,
      date: form.date, type: form.type,
      amount: parseInt(form.amount),
      category: form.category,
      description: form.description,
    })
    setShowForm(false)
    setForm({ date: new Date().toISOString().split('T')[0], type: 'expense', amount: '', category: '交通費', description: '', has_receipt: true, invoice_number: '', receipt_date: new Date().toISOString().split('T')[0] })
    await loadData()
  }

  async function handleDelete(id: string) {
    if (!confirm('削除しますか？')) return
    await supabase.from('petty_cash').delete().eq('id', id)
    await loadData()
  }

  const totalIncome = records.filter(r => r.type === 'income').reduce((s, r) => s + r.amount, 0)
  const totalExpense = records.filter(r => r.type === 'expense').reduce((s, r) => s + r.amount, 0)
  const balance = INITIAL_BALANCE + totalIncome - totalExpense
  const balanceAlert = balance <= ALERT_DANGER ? 'danger' : balance <= ALERT_WARNING ? 'warning' : 'ok'

  return (
    <div className="p-6 max-w-3xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-bold text-gray-900">小口現金管理</h2>
        <button onClick={() => setShowForm(!showForm)}
          className="bg-blue-600 text-white text-sm px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors">
          ＋ 記録追加
        </button>
      </div>

      {/* 残高カード */}
      <div className={`rounded-2xl p-5 mb-6 ${
        balanceAlert === 'danger' ? 'bg-red-50 border border-red-300' :
        balanceAlert === 'warning' ? 'bg-orange-50 border border-orange-200' :
        'bg-white border border-gray-200'
      }`}>
        <div className="text-xs text-gray-500 mb-1">現在残高</div>
        <div className={`text-4xl font-bold mb-3 ${
          balanceAlert === 'danger' ? 'text-red-600' :
          balanceAlert === 'warning' ? 'text-orange-500' :
          'text-gray-900'
        }`}>
          ¥{balance.toLocaleString()}
        </div>
        {balanceAlert === 'danger' && <div className="text-xs text-red-600 font-medium">🚨 残高が危険水準（¥{ALERT_DANGER.toLocaleString()}以下）です。補充が必要です。</div>}
        {balanceAlert === 'warning' && <div className="text-xs text-orange-600 font-medium">⚠️ 残高が少なくなっています（¥{ALERT_WARNING.toLocaleString()}以下）</div>}

        <div className="grid grid-cols-3 gap-3 mt-4">
          <div className="text-center">
            <div className="text-xs text-gray-400">初期残高</div>
            <div className="text-sm font-semibold text-gray-700">¥{INITIAL_BALANCE.toLocaleString()}</div>
          </div>
          <div className="text-center">
            <div className="text-xs text-gray-400">今月収入</div>
            <div className="text-sm font-semibold text-blue-600">+¥{totalIncome.toLocaleString()}</div>
          </div>
          <div className="text-center">
            <div className="text-xs text-gray-400">今月支出</div>
            <div className="text-sm font-semibold text-red-500">-¥{totalExpense.toLocaleString()}</div>
          </div>
        </div>
      </div>

      {/* 入力フォーム */}
      {showForm && (
        <div className="bg-white rounded-2xl border border-gray-200 p-5 mb-6">
          <h3 className="text-sm font-semibold text-gray-700 mb-4">新規記録</h3>
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="flex gap-2">
              <button type="button" onClick={() => setForm(f => ({ ...f, type: 'expense', category: '交通費' }))}
                className={`flex-1 py-2 rounded-lg text-sm font-medium transition-colors ${form.type === 'expense' ? 'bg-red-100 text-red-700' : 'bg-gray-100 text-gray-500'}`}>
                支出（出金）
              </button>
              <button type="button" onClick={() => setForm(f => ({ ...f, type: 'income', category: 'その他' }))}
                className={`flex-1 py-2 rounded-lg text-sm font-medium transition-colors ${form.type === 'income' ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 text-gray-500'}`}>
                収入（補充）
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-gray-500 mb-1">申請日</label>
                <input type="date" value={form.date} onChange={e => setForm(f => ({ ...f, date: e.target.value }))}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">金額（円）</label>
                <input type="number" value={form.amount} placeholder="0"
                  onChange={e => setForm(f => ({ ...f, amount: e.target.value }))} required
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
            </div>

            {form.type === 'expense' && (
              <>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">用途</label>
                  <select value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
                    {PURPOSES.map(p => <option key={p}>{p}</option>)}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">インボイス番号（任意）</label>
                    <input value={form.invoice_number} onChange={e => setForm(f => ({ ...f, invoice_number: e.target.value }))}
                      placeholder="T-XXXXXXX"
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">領収書日付</label>
                    <input type="date" value={form.receipt_date} onChange={e => setForm(f => ({ ...f, receipt_date: e.target.value }))}
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <input type="checkbox" id="receipt" checked={form.has_receipt}
                    onChange={e => setForm(f => ({ ...f, has_receipt: e.target.checked }))}
                    className="rounded" />
                  <label htmlFor="receipt" className="text-sm text-gray-600">領収書あり</label>
                </div>
              </>
            )}

            <div>
              <label className="block text-xs text-gray-500 mb-1">内容・備考</label>
              <input value={form.description} placeholder="例：電車代 渋谷→品川"
                onChange={e => setForm(f => ({ ...f, description: e.target.value }))} required
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>

            <div className="flex gap-2 pt-1">
              <button type="submit" className="flex-1 bg-blue-600 text-white rounded-lg py-2 text-sm font-medium hover:bg-blue-700 transition-colors">保存</button>
              <button type="button" onClick={() => setShowForm(false)} className="flex-1 bg-gray-100 text-gray-600 rounded-lg py-2 text-sm font-medium">キャンセル</button>
            </div>
          </form>
        </div>
      )}

      {/* 記録一覧 */}
      <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
        <div className="px-5 py-3 border-b border-gray-100 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-gray-700">今月の出納記録</h3>
          <span className="text-xs text-gray-400">{records.length}件</span>
        </div>
        {loading ? (
          <div className="p-6 text-center text-sm text-gray-400">読み込み中...</div>
        ) : records.length === 0 ? (
          <div className="p-6 text-center text-sm text-gray-400">記録がありません</div>
        ) : (
          <div className="divide-y divide-gray-50">
            {records.map(r => (
              <div key={r.id} className="px-5 py-3 flex items-center gap-3">
                <div className="text-xs text-gray-400 w-12">
                  {new Date(r.date).toLocaleDateString('ja-JP', { month: 'numeric', day: 'numeric' })}
                </div>
                <div className={`text-xs px-2 py-0.5 rounded-full font-medium ${r.type === 'expense' ? 'bg-red-50 text-red-600' : 'bg-blue-50 text-blue-600'}`}>
                  {r.type === 'expense' ? '支出' : '収入'}
                </div>
                {r.category && <div className="text-xs text-gray-400 hidden sm:block">{r.category}</div>}
                <div className="text-sm text-gray-700 flex-1 truncate">{r.description}</div>
                <div className={`text-sm font-semibold ${r.type === 'expense' ? 'text-red-500' : 'text-blue-600'}`}>
                  {r.type === 'expense' ? '-' : '+'}¥{r.amount.toLocaleString()}
                </div>
                <button onClick={() => handleDelete(r.id)}
                  className="text-gray-300 hover:text-red-400 text-xs transition-colors ml-1">✕</button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
