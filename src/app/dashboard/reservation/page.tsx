'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'

type Reservation = {
  id: string
  patient_name: string
  patient_kana: string | null
  patient_phone: string | null
  patient_email: string | null
  treatment_type: string
  doctor_name: string | null
  reserved_date: string
  reserved_time: string
  duration_minutes: number
  status: string
  note: string | null
}

const TREATMENT_TYPES = [
  '美容点滴', '高濃度ビタミンC点滴', 'プラセンタ注射', 'にんにく注射',
  'ダイエット外来', '美肌外来', 'AGA治療', 'ED治療',
  'アンチエイジング', '睡眠外来', '禁煙外来', 'その他',
]

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  confirmed: { label: '予約確定', color: 'bg-blue-100 text-blue-700' },
  completed: { label: '診療済', color: 'bg-green-100 text-green-700' },
  cancelled: { label: 'キャンセル', color: 'bg-gray-100 text-gray-500' },
  no_show: { label: '未来院', color: 'bg-red-100 text-red-600' },
}

const TIME_SLOTS = Array.from({ length: 26 }, (_, i) => {
  const totalMin = 9 * 60 + i * 30
  const h = Math.floor(totalMin / 60)
  const m = totalMin % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
})

function formatDate(dateStr: string) {
  const d = new Date(dateStr)
  return `${d.getMonth() + 1}/${d.getDate()}(${['日', '月', '火', '水', '木', '金', '土'][d.getDay()]})`
}

function getWeekDates(base: Date) {
  const monday = new Date(base)
  monday.setDate(base.getDate() - ((base.getDay() + 6) % 7))
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday)
    d.setDate(monday.getDate() + i)
    return d.toISOString().split('T')[0]
  })
}

export default function ReservationPage() {
  const supabase = createClient()
  const [clinicId, setClinicId] = useState<string | null>(null)
  const [reservations, setReservations] = useState<Reservation[]>([])
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState<'week' | 'list' | 'new'>('week')
  const [weekBase, setWeekBase] = useState(new Date())
  const [filterStatus, setFilterStatus] = useState<string>('all')
  const [filterDate, setFilterDate] = useState('')

  const [form, setForm] = useState({
    patient_name: '',
    patient_kana: '',
    patient_phone: '',
    patient_email: '',
    treatment_type: TREATMENT_TYPES[0],
    doctor_name: '',
    reserved_date: new Date().toISOString().split('T')[0],
    reserved_time: '10:00',
    duration_minutes: 30,
    note: '',
  })
  const [submitting, setSubmitting] = useState(false)
  const [editTarget, setEditTarget] = useState<Reservation | null>(null)
  const [showEdit, setShowEdit] = useState(false)

  useEffect(() => {
    loadData()
  }, [])

  async function loadData() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    const { data: u } = await supabase.from('users').select('clinic_id').eq('id', user.id).single()
    if (u) setClinicId(u.clinic_id)

    const from = new Date()
    from.setDate(1)
    from.setMonth(from.getMonth() - 1)
    const { data } = await supabase
      .from('reservations')
      .select('*')
      .gte('reserved_date', from.toISOString().split('T')[0])
      .order('reserved_date', { ascending: true })
      .order('reserved_time', { ascending: true })

    if (data) setReservations(data)
    setLoading(false)
  }

  async function submitNew(e: React.FormEvent) {
    e.preventDefault()
    if (!clinicId) return
    setSubmitting(true)
    await supabase.from('reservations').insert({
      clinic_id: clinicId,
      ...form,
    })
    setForm({
      patient_name: '', patient_kana: '', patient_phone: '', patient_email: '',
      treatment_type: TREATMENT_TYPES[0], doctor_name: '',
      reserved_date: new Date().toISOString().split('T')[0],
      reserved_time: '10:00', duration_minutes: 30, note: '',
    })
    await loadData()
    setTab('list')
    setSubmitting(false)
  }

  async function updateStatus(id: string, status: string) {
    await supabase.from('reservations').update({ status }).eq('id', id)
    await loadData()
  }

  async function submitEdit(e: React.FormEvent) {
    e.preventDefault()
    if (!editTarget) return
    await supabase.from('reservations').update({
      patient_name: editTarget.patient_name,
      patient_kana: editTarget.patient_kana,
      patient_phone: editTarget.patient_phone,
      treatment_type: editTarget.treatment_type,
      doctor_name: editTarget.doctor_name,
      reserved_date: editTarget.reserved_date,
      reserved_time: editTarget.reserved_time,
      duration_minutes: editTarget.duration_minutes,
      note: editTarget.note,
    }).eq('id', editTarget.id)
    setShowEdit(false)
    setEditTarget(null)
    await loadData()
  }

  const weekDates = getWeekDates(weekBase)

  const todayStr = new Date().toISOString().split('T')[0]

  const filteredReservations = reservations.filter(r => {
    if (filterStatus !== 'all' && r.status !== filterStatus) return false
    if (filterDate && r.reserved_date !== filterDate) return false
    return true
  })

  // 週カレンダー用: 日付×時間帯
  const weekReservations = (date: string) =>
    reservations.filter(r => r.reserved_date === date && r.status !== 'cancelled')

  const todayCount = reservations.filter(r => r.reserved_date === todayStr && r.status === 'confirmed').length
  const thisMonthCount = reservations.filter(r => {
    const m = new Date().toISOString().slice(0, 7)
    return r.reserved_date.startsWith(m) && r.status !== 'cancelled'
  }).length

  return (
    <div className="p-4 max-w-5xl mx-auto">
      <div className="flex items-center justify-between mb-5">
        <div>
          <h2 className="text-xl font-bold text-gray-900">自由診療予約管理</h2>
          <p className="text-xs text-gray-400 mt-0.5">自由診療の予約受付・スケジュール管理</p>
        </div>
        <div className="flex gap-3 text-center">
          <div className="bg-blue-50 rounded-xl px-4 py-2">
            <div className="text-xs text-blue-500">本日の予約</div>
            <div className="text-xl font-bold text-blue-700">{todayCount}件</div>
          </div>
          <div className="bg-gray-50 rounded-xl px-4 py-2">
            <div className="text-xs text-gray-400">今月合計</div>
            <div className="text-xl font-bold text-gray-700">{thisMonthCount}件</div>
          </div>
        </div>
      </div>

      {/* タブ */}
      <div className="flex gap-1 bg-gray-100 rounded-xl p-1 mb-5">
        {[
          { key: 'week', label: '週カレンダー' },
          { key: 'list', label: '予約一覧' },
          { key: 'new', label: '+ 新規予約' },
        ].map(t => (
          <button key={t.key} onClick={() => setTab(t.key as any)}
            className={`flex-1 py-2 rounded-lg text-sm font-medium transition-colors ${tab === t.key ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'}`}>
            {t.label}
          </button>
        ))}
      </div>

      {/* 週カレンダー */}
      {tab === 'week' && (
        <div>
          <div className="flex items-center justify-between mb-3">
            <button onClick={() => { const d = new Date(weekBase); d.setDate(d.getDate() - 7); setWeekBase(d) }}
              className="p-2 rounded-lg hover:bg-gray-100 text-gray-600">← 前週</button>
            <span className="text-sm font-semibold text-gray-700">
              {weekDates[0].slice(5).replace('-', '/')} 〜 {weekDates[6].slice(5).replace('-', '/')}
            </span>
            <button onClick={() => { const d = new Date(weekBase); d.setDate(d.getDate() + 7); setWeekBase(d) }}
              className="p-2 rounded-lg hover:bg-gray-100 text-gray-600">次週 →</button>
          </div>
          <div className="grid grid-cols-7 gap-1">
            {weekDates.map((date, idx) => {
              const dayReservations = weekReservations(date)
              const isToday = date === todayStr
              const dayNames = ['月', '火', '水', '木', '金', '土', '日']
              const isSat = idx === 5
              const isSun = idx === 6
              return (
                <div key={date} className={`min-h-32 rounded-xl border p-2 ${isToday ? 'border-blue-400 bg-blue-50' : 'border-gray-200 bg-white'}`}>
                  <div className={`text-center text-xs font-semibold mb-1 ${isSun ? 'text-red-500' : isSat ? 'text-blue-500' : isToday ? 'text-blue-700' : 'text-gray-500'}`}>
                    {date.slice(8)}日({dayNames[idx]})
                  </div>
                  <div className="space-y-1">
                    {dayReservations.map(r => (
                      <button key={r.id} onClick={() => { setEditTarget(r); setShowEdit(true) }}
                        className="w-full text-left rounded-lg bg-blue-600 text-white px-1.5 py-1 text-xs leading-tight hover:bg-blue-700 transition-colors">
                        <div className="font-medium">{r.reserved_time.slice(0, 5)}</div>
                        <div className="truncate">{r.patient_name}</div>
                        <div className="truncate opacity-80">{r.treatment_type}</div>
                      </button>
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* 予約一覧 */}
      {tab === 'list' && (
        <div>
          {/* フィルター */}
          <div className="flex gap-2 mb-4 flex-wrap">
            <input type="date" value={filterDate} onChange={e => setFilterDate(e.target.value)}
              className="border border-gray-200 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
            <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)}
              className="border border-gray-200 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
              <option value="all">すべてのステータス</option>
              {Object.entries(STATUS_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{v.label}</option>
              ))}
            </select>
            {(filterDate || filterStatus !== 'all') && (
              <button onClick={() => { setFilterDate(''); setFilterStatus('all') }}
                className="text-xs text-gray-400 hover:text-gray-600 px-2">クリア</button>
            )}
          </div>

          {loading ? (
            <div className="text-center py-8 text-sm text-gray-400">読み込み中...</div>
          ) : filteredReservations.length === 0 ? (
            <div className="text-center py-8 text-sm text-gray-400">予約がありません</div>
          ) : (
            <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
              <div className="divide-y divide-gray-50">
                {filteredReservations.map(r => {
                  const s = STATUS_LABELS[r.status] || STATUS_LABELS.confirmed
                  return (
                    <div key={r.id} className="px-4 py-3 flex items-center gap-3">
                      <div className="w-24 shrink-0">
                        <div className="text-sm font-medium text-gray-700">{formatDate(r.reserved_date)}</div>
                        <div className="text-xs text-gray-400">{r.reserved_time.slice(0, 5)}</div>
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-semibold text-gray-900">{r.patient_name}
                          {r.patient_kana && <span className="text-xs text-gray-400 font-normal ml-1">（{r.patient_kana}）</span>}
                        </div>
                        <div className="text-xs text-gray-500">{r.treatment_type}
                          {r.doctor_name && ` / ${r.doctor_name}`}
                          {r.patient_phone && ` / ${r.patient_phone}`}
                        </div>
                        {r.note && <div className="text-xs text-gray-400 truncate">{r.note}</div>}
                      </div>
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium shrink-0 ${s.color}`}>{s.label}</span>
                      <div className="flex gap-1 shrink-0">
                        {r.status === 'confirmed' && (
                          <>
                            <button onClick={() => updateStatus(r.id, 'completed')}
                              className="text-xs bg-green-50 text-green-700 rounded-lg px-2 py-1 hover:bg-green-100">診療済</button>
                            <button onClick={() => updateStatus(r.id, 'no_show')}
                              className="text-xs bg-red-50 text-red-600 rounded-lg px-2 py-1 hover:bg-red-100">未来院</button>
                            <button onClick={() => updateStatus(r.id, 'cancelled')}
                              className="text-xs bg-gray-50 text-gray-500 rounded-lg px-2 py-1 hover:bg-gray-100">取消</button>
                          </>
                        )}
                        <button onClick={() => { setEditTarget(r); setShowEdit(true) }}
                          className="text-xs text-blue-600 hover:underline px-1">編集</button>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 新規予約 */}
      {tab === 'new' && (
        <div className="bg-white rounded-2xl border border-gray-200 p-6 max-w-lg">
          <h3 className="text-sm font-semibold text-gray-700 mb-4">新規予約登録</h3>
          <form onSubmit={submitNew} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-gray-500 mb-1">患者氏名 *</label>
                <input required value={form.patient_name} onChange={e => setForm(f => ({ ...f, patient_name: e.target.value }))}
                  placeholder="山田 太郎"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">フリガナ</label>
                <input value={form.patient_kana} onChange={e => setForm(f => ({ ...f, patient_kana: e.target.value }))}
                  placeholder="ヤマダ タロウ"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-gray-500 mb-1">電話番号</label>
                <input type="tel" value={form.patient_phone} onChange={e => setForm(f => ({ ...f, patient_phone: e.target.value }))}
                  placeholder="090-0000-0000"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">メールアドレス</label>
                <input type="email" value={form.patient_email} onChange={e => setForm(f => ({ ...f, patient_email: e.target.value }))}
                  placeholder="example@mail.com"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">治療種別 *</label>
              <select required value={form.treatment_type} onChange={e => setForm(f => ({ ...f, treatment_type: e.target.value }))}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
                {TREATMENT_TYPES.map(t => <option key={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">担当医師</label>
              <input value={form.doctor_name} onChange={e => setForm(f => ({ ...f, doctor_name: e.target.value }))}
                placeholder="先生のお名前"
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <label className="block text-xs text-gray-500 mb-1">予約日 *</label>
                <input required type="date" value={form.reserved_date} onChange={e => setForm(f => ({ ...f, reserved_date: e.target.value }))}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">時刻 *</label>
                <select required value={form.reserved_time} onChange={e => setForm(f => ({ ...f, reserved_time: e.target.value }))}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
                  {TIME_SLOTS.map(t => <option key={t}>{t}</option>)}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">所要時間</label>
              <select value={form.duration_minutes} onChange={e => setForm(f => ({ ...f, duration_minutes: Number(e.target.value) }))}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
                {[15, 30, 45, 60, 90, 120].map(m => <option key={m} value={m}>{m}分</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">備考</label>
              <textarea value={form.note} onChange={e => setForm(f => ({ ...f, note: e.target.value }))}
                rows={2} placeholder="特記事項があれば"
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
            <button type="submit" disabled={submitting}
              className="w-full bg-blue-600 text-white rounded-xl py-3 font-bold text-sm hover:bg-blue-700 disabled:opacity-50 transition-colors">
              {submitting ? '登録中...' : '予約を登録する'}
            </button>
          </form>
        </div>
      )}

      {/* 編集モーダル */}
      {showEdit && editTarget && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-md max-h-screen overflow-y-auto">
            <h3 className="text-sm font-semibold mb-1">予約編集</h3>
            <p className="text-xs text-gray-500 mb-4">{formatDate(editTarget.reserved_date)} {editTarget.reserved_time.slice(0, 5)}</p>
            <form onSubmit={submitEdit} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-gray-500 mb-1">患者氏名</label>
                  <input value={editTarget.patient_name}
                    onChange={e => setEditTarget(t => t ? { ...t, patient_name: e.target.value } : t)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                </div>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">電話番号</label>
                  <input value={editTarget.patient_phone || ''}
                    onChange={e => setEditTarget(t => t ? { ...t, patient_phone: e.target.value } : t)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                </div>
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">治療種別</label>
                <select value={editTarget.treatment_type}
                  onChange={e => setEditTarget(t => t ? { ...t, treatment_type: e.target.value } : t)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
                  {TREATMENT_TYPES.map(t => <option key={t}>{t}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-gray-500 mb-1">予約日</label>
                  <input type="date" value={editTarget.reserved_date}
                    onChange={e => setEditTarget(t => t ? { ...t, reserved_date: e.target.value } : t)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                </div>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">時刻</label>
                  <select value={editTarget.reserved_time.slice(0, 5)}
                    onChange={e => setEditTarget(t => t ? { ...t, reserved_time: e.target.value } : t)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
                    {TIME_SLOTS.map(t => <option key={t}>{t}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">ステータス</label>
                <select value={editTarget.status}
                  onChange={e => setEditTarget(t => t ? { ...t, status: e.target.value } : t)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
                  {Object.entries(STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">備考</label>
                <textarea value={editTarget.note || ''} rows={2}
                  onChange={e => setEditTarget(t => t ? { ...t, note: e.target.value } : t)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              <div className="flex gap-2 pt-1">
                <button type="submit" className="flex-1 bg-blue-600 text-white rounded-lg py-2 text-sm font-medium">保存</button>
                <button type="button" onClick={() => { setShowEdit(false); setEditTarget(null) }}
                  className="flex-1 bg-gray-100 text-gray-600 rounded-lg py-2 text-sm font-medium">キャンセル</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
