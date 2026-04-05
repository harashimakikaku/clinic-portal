'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'

type JifeeRecord = {
  id: string
  date: string
  patient_name: string | null
  item_name: string
  amount: number
  payment_method: string | null
  status: 'unpaid' | 'paid'
  paid_at: string | null
}

type MonthlyRecord = {
  id: string
  year: number
  month: number
  new_patients: number
  revisit_patients: number
  total_patients: number
  insurance_points: number
  insurance_amount: number
  jifee_amount: number
  total_amount: number
  note: string | null
}

const PAYMENT_METHODS = ['現金', 'カード', '振込']

export default function SalesPage() {
  const [tab, setTab] = useState<'jifee' | 'monthly'>('jifee')
  const [jifeeRecords, setJifeeRecords] = useState<JifeeRecord[]>([])
  const [monthly, setMonthly] = useState<MonthlyRecord | null>(null)
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [clinicId, setClinicId] = useState<string | null>(null)
  const [userId, setUserId] = useState<string | null>(null)
  const supabase = createClient()

  const now = new Date()
  const [year, setYear] = useState(now.getFullYear())
  const [month, setMonth] = useState(now.getMonth() + 1)

  const [form, setForm] = useState({
    date: now.toISOString().split('T')[0],
    patient_name: '',
    item_name: '',
    amount: '',
    payment_method: '現金',
    status: 'paid' as 'paid' | 'unpaid',
  })

  const [monthlyForm, setMonthlyForm] = useState({
    new_patients: '', revisit_patients: '', total_patients: '',
    insurance_points: '', insurance_amount: '', note: '',
  })

  useEffect(() => { loadData() }, [year, month])

  async function loadData() {
    setLoading(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    setUserId(user.id)
    const { data: u } = await supabase.from('users').select('clinic_id').eq('id', user.id).single()
    if (u) setClinicId(u.clinic_id)

    const firstDay = `${year}-${String(month).padStart(2, '0')}-01`
    const lastDay = new Date(year, month, 0).toISOString().split('T')[0]

    const { data: jifee } = await supabase
      .from('sales_jifee').select('*')
      .gte('date', firstDay).lte('date', lastDay)
      .order('date', { ascending: false })
    if (jifee) setJifeeRecords(jifee)

    const { data: mon } = await supabase
      .from('sales_monthly').select('*')
      .eq('year', year).eq('month', month).single()
    setMonthly(mon || null)
    if (mon) {
      setMonthlyForm({
        new_patients: String(mon.new_patients),
        revisit_patients: String(mon.revisit_patients),
        total_patients: String(mon.total_patients),
        insurance_points: String(mon.insurance_points),
        insurance_amount: String(mon.insurance_amount),
        note: mon.note || '',
      })
    }
    setLoading(false)
  }

  async function handleJifeeSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!clinicId || !userId) return
    await supabase.from('sales_jifee').insert({
      clinic_id: clinicId, recorded_by: userId,
      date: form.date, patient_name: form.patient_name || null,
      item_name: form.item_name, amount: parseInt(form.amount),
      payment_method: form.payment_method, status: form.status,
      paid_at: form.status === 'paid' ? form.date : null,
    })
    setShowForm(false)
    setForm({ date: now.toISOString().split('T')[0], patient_name: '', item_name: '', amount: '', payment_method: '現金', status: 'paid' })
    await loadData()
  }

  async function handleMonthlySubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!clinicId || !userId) return
    const jifeeTotal = jifeeRecords.filter(r => r.status === 'paid').reduce((s, r) => s + r.amount, 0)
    const payload = {
      clinic_id: clinicId, year, month,
      new_patients: parseInt(monthlyForm.new_patients) || 0,
      revisit_patients: parseInt(monthlyForm.revisit_patients) || 0,
      total_patients: parseInt(monthlyForm.total_patients) || 0,
      insurance_points: parseInt(monthlyForm.insurance_points) || 0,
      insurance_amount: parseInt(monthlyForm.insurance_amount) || 0,
      jifee_amount: jifeeTotal,
      total_amount: (parseInt(monthlyForm.insurance_amount) || 0) + jifeeTotal,
      note: monthlyForm.note || null,
      updated_by: userId,
      updated_at: new Date().toISOString(),
    }
    await supabase.from('sales_monthly').upsert(payload, { onConflict: 'clinic_id,year,month' })
    await loadData()
  }

  async function togglePaid(record: JifeeRecord) {
    const newStatus = record.status === 'paid' ? 'unpaid' : 'paid'
    await supabase.from('sales_jifee').update({
      status: newStatus, paid_at: newStatus === 'paid' ? new Date().toISOString().split('T')[0] : null
    }).eq('id', record.id)
    await loadData()
  }

  const jifeeTotal = jifeeRecords.filter(r => r.status === 'paid').reduce((s, r) => s + r.amount, 0)
  const jifeeUnpaid = jifeeRecords.filter(r => r.status === 'unpaid').reduce((s, r) => s + r.amount, 0)

  function prevMonth() {
    if (month === 1) { setYear(y => y - 1); setMonth(12) } else setMonth(m => m - 1)
  }
  function nextMonth() {
    if (month === 12) { setYear(y => y + 1); setMonth(1) } else setMonth(m => m + 1)
  }

  return (
    <div className="p-6 max-w-3xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-bold text-gray-900">売上管理</h2>
        <div className="flex items-center gap-2">
          <button onClick={prevMonth} className="text-gray-400 hover:text-gray-600 px-2">‹</button>
          <span className="text-sm font-medium text-gray-700">{year}年{month}月</span>
          <button onClick={nextMonth} className="text-gray-400 hover:text-gray-600 px-2">›</button>
        </div>
      </div>

      {/* タブ */}
      <div className="flex gap-1 bg-gray-100 rounded-xl p-1 mb-6">
        <button onClick={() => setTab('jifee')}
          className={`flex-1 py-2 rounded-lg text-sm font-medium transition-colors ${tab === 'jifee' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'}`}>
          自費診療
        </button>
        <button onClick={() => setTab('monthly')}
          className={`flex-1 py-2 rounded-lg text-sm font-medium transition-colors ${tab === 'monthly' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'}`}>
          月計表
        </button>
      </div>

      {tab === 'jifee' && (
        <>
          {/* サマリ */}
          <div className="grid grid-cols-3 gap-4 mb-6">
            <div className="bg-white rounded-xl border border-gray-200 p-4 text-center">
              <div className="text-xs text-gray-400 mb-1">入金済</div>
              <div className="text-lg font-bold text-green-600">¥{jifeeTotal.toLocaleString()}</div>
            </div>
            <div className="bg-white rounded-xl border border-gray-200 p-4 text-center">
              <div className="text-xs text-gray-400 mb-1">未入金</div>
              <div className="text-lg font-bold text-red-500">¥{jifeeUnpaid.toLocaleString()}</div>
            </div>
            <div className="bg-white rounded-xl border border-gray-200 p-4 text-center">
              <div className="text-xs text-gray-400 mb-1">件数</div>
              <div className="text-lg font-bold text-gray-900">{jifeeRecords.length}件</div>
            </div>
          </div>

          <div className="flex justify-end mb-4">
            <button onClick={() => setShowForm(!showForm)}
              className="bg-blue-600 text-white text-sm px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors">
              ＋ 売上追加
            </button>
          </div>

          {showForm && (
            <div className="bg-white rounded-2xl border border-gray-200 p-5 mb-6">
              <form onSubmit={handleJifeeSubmit} className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">日付</label>
                    <input type="date" value={form.date} onChange={e => setForm(f => ({ ...f, date: e.target.value }))}
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">患者名（任意）</label>
                    <input value={form.patient_name} onChange={e => setForm(f => ({ ...f, patient_name: e.target.value }))}
                      placeholder="山田 太郎"
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">診療内容・品目</label>
                  <input value={form.item_name} onChange={e => setForm(f => ({ ...f, item_name: e.target.value }))}
                    placeholder="例：点滴・エクソソーム" required
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">金額（円）</label>
                    <input type="number" value={form.amount} onChange={e => setForm(f => ({ ...f, amount: e.target.value }))}
                      placeholder="0" required
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">支払方法</label>
                    <select value={form.payment_method} onChange={e => setForm(f => ({ ...f, payment_method: e.target.value }))}
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
                      {PAYMENT_METHODS.map(m => <option key={m}>{m}</option>)}
                    </select>
                  </div>
                </div>
                <div className="flex gap-2">
                  {(['paid', 'unpaid'] as const).map(s => (
                    <button key={s} type="button" onClick={() => setForm(f => ({ ...f, status: s }))}
                      className={`flex-1 py-2 rounded-lg text-sm font-medium transition-colors ${form.status === s ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-500'}`}>
                      {s === 'paid' ? '入金済' : '未入金'}
                    </button>
                  ))}
                </div>
                <div className="flex gap-2 pt-1">
                  <button type="submit" className="flex-1 bg-blue-600 text-white rounded-lg py-2 text-sm font-medium hover:bg-blue-700 transition-colors">保存</button>
                  <button type="button" onClick={() => setShowForm(false)} className="flex-1 bg-gray-100 text-gray-600 rounded-lg py-2 text-sm font-medium">キャンセル</button>
                </div>
              </form>
            </div>
          )}

          <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
            <div className="divide-y divide-gray-50">
              {loading ? (
                <div className="p-6 text-center text-sm text-gray-400">読み込み中...</div>
              ) : jifeeRecords.length === 0 ? (
                <div className="p-6 text-center text-sm text-gray-400">記録がありません</div>
              ) : jifeeRecords.map(r => (
                <div key={r.id} className="px-5 py-3 flex items-center gap-3">
                  <div className="text-xs text-gray-400 w-12">
                    {new Date(r.date).toLocaleDateString('ja-JP', { month: 'numeric', day: 'numeric' })}
                  </div>
                  <div className="flex-1">
                    <div className="text-sm text-gray-800">{r.item_name}</div>
                    {r.patient_name && <div className="text-xs text-gray-400">{r.patient_name}</div>}
                  </div>
                  <div className="text-sm font-semibold text-gray-800">¥{r.amount.toLocaleString()}</div>
                  <button onClick={() => togglePaid(r)}
                    className={`text-xs px-2.5 py-1 rounded-full font-medium transition-colors ${r.status === 'paid' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-600'}`}>
                    {r.status === 'paid' ? '入金済' : '未入金'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {tab === 'monthly' && (
        <div className="bg-white rounded-2xl border border-gray-200 p-5">
          <h3 className="text-sm font-semibold text-gray-700 mb-4">{year}年{month}月 月計表</h3>
          <form onSubmit={handleMonthlySubmit} className="space-y-3">
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-gray-500 mb-1">初診数</label>
                <input type="number" value={monthlyForm.new_patients}
                  onChange={e => setMonthlyForm(f => ({ ...f, new_patients: e.target.value }))}
                  placeholder="0"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">再診数</label>
                <input type="number" value={monthlyForm.revisit_patients}
                  onChange={e => setMonthlyForm(f => ({ ...f, revisit_patients: e.target.value }))}
                  placeholder="0"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">延患者数</label>
                <input type="number" value={monthlyForm.total_patients}
                  onChange={e => setMonthlyForm(f => ({ ...f, total_patients: e.target.value }))}
                  placeholder="0"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-gray-500 mb-1">保険点数</label>
                <input type="number" value={monthlyForm.insurance_points}
                  onChange={e => setMonthlyForm(f => ({ ...f, insurance_points: e.target.value }))}
                  placeholder="0"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">保険診療売上（円）</label>
                <input type="number" value={monthlyForm.insurance_amount}
                  onChange={e => setMonthlyForm(f => ({ ...f, insurance_amount: e.target.value }))}
                  placeholder="0"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
            </div>
            <div className="bg-gray-50 rounded-xl p-3 text-sm">
              <div className="flex justify-between text-gray-500 mb-1">
                <span>自費売上（自動）</span>
                <span>¥{jifeeTotal.toLocaleString()}</span>
              </div>
              <div className="flex justify-between font-semibold text-gray-900">
                <span>合計</span>
                <span>¥{((parseInt(monthlyForm.insurance_amount) || 0) + jifeeTotal).toLocaleString()}</span>
              </div>
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">備考</label>
              <input value={monthlyForm.note} onChange={e => setMonthlyForm(f => ({ ...f, note: e.target.value }))}
                placeholder="任意"
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
            <button type="submit" className="w-full bg-blue-600 text-white rounded-lg py-2 text-sm font-medium hover:bg-blue-700 transition-colors">
              保存
            </button>
          </form>
        </div>
      )}
    </div>
  )
}
