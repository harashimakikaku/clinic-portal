'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'

type AttendanceRecord = {
  id: string
  date: string
  clock_in: string | null
  clock_out: string | null
  break_minutes: number
  overtime_minutes: number
  note: string | null
}

type CorrectionLog = {
  id: string
  date: string
  old_clock_in: string | null
  old_clock_out: string | null
  new_clock_in: string | null
  new_clock_out: string | null
  reason: string
  created_at: string
}

export default function AttendancePage() {
  const [records, setRecords] = useState<AttendanceRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [clockLoading, setClockLoading] = useState(false)
  const [todayRecord, setTodayRecord] = useState<AttendanceRecord | null>(null)
  const [userId, setUserId] = useState<string | null>(null)
  const [clinicId, setClinicId] = useState<string | null>(null)
  const [userName, setUserName] = useState('')
  const [tab, setTab] = useState<'today' | 'history' | 'correction'>('today')
  const [showCorrection, setShowCorrection] = useState(false)
  const [correctionTarget, setCorrectionTarget] = useState<AttendanceRecord | null>(null)
  const [now, setNow] = useState(new Date())
  const supabase = createClient()

  const today = new Date().toISOString().split('T')[0]

  const [correctionForm, setCorrectionForm] = useState({
    clock_in: '', clock_out: '', reason: ''
  })

  useEffect(() => {
    loadData()
    const timer = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])

  async function loadData() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    setUserId(user.id)
    const { data: u } = await supabase.from('users').select('clinic_id, name').eq('id', user.id).single()
    if (u) { setClinicId(u.clinic_id); setUserName(u.name) }

    const firstDay = new Date(); firstDay.setDate(1)
    const { data } = await supabase.from('attendance').select('*')
      .gte('date', firstDay.toISOString().split('T')[0])
      .order('date', { ascending: false })

    if (data) {
      setRecords(data)
      const rec = data.find(r => r.date === today)
      setTodayRecord(rec || null)
    }
    setLoading(false)
  }

  async function clockIn() {
    if (!userId || !clinicId) return
    setClockLoading(true)
    await supabase.from('attendance').upsert({
      clinic_id: clinicId, user_id: userId, date: today,
      clock_in: new Date().toISOString(),
    }, { onConflict: 'clinic_id,user_id,date' })
    await loadData()
    setClockLoading(false)
  }

  async function clockOut() {
    if (!userId || !todayRecord) return
    setClockLoading(true)
    await supabase.from('attendance').update({ clock_out: new Date().toISOString() }).eq('id', todayRecord.id)
    await loadData()
    setClockLoading(false)
  }

  async function submitCorrection(e: React.FormEvent) {
    e.preventDefault()
    if (!correctionTarget || !clinicId || !userId) return

    // 修正ログ記録
    await supabase.from('inventory_transactions') // 修正ログは別途テーブルが必要だが今はattendanceのnoteに記録
    await supabase.from('attendance').update({
      clock_in: correctionForm.clock_in ? new Date(`${correctionTarget.date}T${correctionForm.clock_in}:00`).toISOString() : correctionTarget.clock_in,
      clock_out: correctionForm.clock_out ? new Date(`${correctionTarget.date}T${correctionForm.clock_out}:00`).toISOString() : correctionTarget.clock_out,
      note: `[修正] ${correctionForm.reason}`,
    }).eq('id', correctionTarget.id)

    setShowCorrection(false)
    setCorrectionTarget(null)
    await loadData()
  }

  function formatTime(iso: string | null) {
    if (!iso) return '--:--'
    return new Date(iso).toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' })
  }

  function formatHours(minutes: number) {
    if (!minutes) return '0:00'
    return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`
  }

  function formatDate(dateStr: string) {
    const d = new Date(dateStr)
    return `${d.getMonth() + 1}/${d.getDate()}(${['日', '月', '火', '水', '木', '金', '土'][d.getDay()]})`
  }

  const totalOvertimeMin = records.reduce((s, r) => s + (r.overtime_minutes || 0), 0)
  const totalOvertimeHours = Math.floor(totalOvertimeMin / 60)
  const overtimeWarning = totalOvertimeHours >= 35
  const overtimeDanger = totalOvertimeHours >= 40

  const clockedInToday = !!todayRecord?.clock_in
  const clockedOutToday = !!todayRecord?.clock_out

  return (
    <div className="p-6 max-w-3xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl font-bold text-gray-900">勤怠管理</h2>
          <p className="text-xs text-gray-400 mt-0.5">{userName}</p>
        </div>
        <div className="text-right">
          <div className="text-2xl font-bold text-gray-900 tabular-nums">
            {now.toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
          </div>
          <div className="text-xs text-gray-400">
            {now.toLocaleDateString('ja-JP', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'short' })}
          </div>
        </div>
      </div>

      {/* タブ */}
      <div className="flex gap-1 bg-gray-100 rounded-xl p-1 mb-5">
        {[
          { key: 'today', label: '打刻' },
          { key: 'history', label: '勤務履歴' },
          { key: 'correction', label: '修正申請' },
        ].map(t => (
          <button key={t.key} onClick={() => setTab(t.key as any)}
            className={`flex-1 py-2 rounded-lg text-sm font-medium transition-colors ${tab === t.key ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'}`}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'today' && (
        <>
          {/* 打刻カード */}
          <div className="bg-white rounded-2xl border border-gray-200 p-6 mb-5">
            <div className="flex items-center gap-6 mb-6">
              <div className="text-center flex-1">
                <div className="text-xs text-gray-400 mb-1">出勤</div>
                <div className="text-3xl font-bold text-gray-900">{formatTime(todayRecord?.clock_in || null)}</div>
              </div>
              <div className="text-gray-200 text-3xl">—</div>
              <div className="text-center flex-1">
                <div className="text-xs text-gray-400 mb-1">退勤</div>
                <div className="text-3xl font-bold text-gray-900">{formatTime(todayRecord?.clock_out || null)}</div>
              </div>
              {todayRecord?.clock_in && todayRecord?.clock_out && (
                <div className="text-center flex-1">
                  <div className="text-xs text-gray-400 mb-1">残業</div>
                  <div className={`text-2xl font-bold ${(todayRecord.overtime_minutes || 0) > 0 ? 'text-orange-500' : 'text-gray-400'}`}>
                    {formatHours(todayRecord.overtime_minutes || 0)}
                  </div>
                </div>
              )}
            </div>

            <div className="flex gap-3">
              <button onClick={clockIn} disabled={clockLoading || clockedInToday}
                className="flex-1 bg-blue-600 text-white rounded-xl py-4 font-bold text-lg hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
                {clockedInToday ? '出勤済み' : '出勤'}
              </button>
              <button onClick={clockOut} disabled={clockLoading || !clockedInToday || clockedOutToday}
                className="flex-1 bg-gray-800 text-white rounded-xl py-4 font-bold text-lg hover:bg-gray-900 disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
                {clockedOutToday ? '退勤済み' : '退勤'}
              </button>
            </div>
          </div>

          {/* 今月サマリ */}
          <div className={`rounded-xl p-4 ${overtimeDanger ? 'bg-red-50 border border-red-300' : overtimeWarning ? 'bg-orange-50 border border-orange-200' : 'bg-gray-50 border border-gray-200'}`}>
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs text-gray-500 mb-0.5">今月の残業時間</div>
                <div className={`text-2xl font-bold ${overtimeDanger ? 'text-red-600' : overtimeWarning ? 'text-orange-500' : 'text-gray-900'}`}>
                  {totalOvertimeHours}時間{totalOvertimeMin % 60}分
                </div>
              </div>
              <div className="text-right">
                <div className="text-xs text-gray-400">法定上限まで</div>
                <div className={`text-xl font-bold ${overtimeDanger ? 'text-red-600' : 'text-gray-700'}`}>
                  {Math.max(0, 40 - totalOvertimeHours)}時間
                </div>
              </div>
            </div>
            {overtimeDanger && <div className="text-xs text-red-600 font-medium mt-2">🚨 月45時間の上限に達しています。院長に相談してください。</div>}
            {overtimeWarning && !overtimeDanger && <div className="text-xs text-orange-600 mt-2">⚠️ 残業時間が35時間を超えています。</div>}
          </div>
        </>
      )}

      {tab === 'history' && (
        <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
          <div className="px-5 py-3 border-b border-gray-100 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-gray-700">今月の勤怠履歴</h3>
            <span className="text-xs text-gray-400">{records.length}日</span>
          </div>
          {loading ? (
            <div className="p-6 text-center text-sm text-gray-400">読み込み中...</div>
          ) : records.length === 0 ? (
            <div className="p-6 text-center text-sm text-gray-400">記録がありません</div>
          ) : (
            <div className="divide-y divide-gray-50">
              {records.map(r => {
                const workMin = r.clock_in && r.clock_out
                  ? Math.floor((new Date(r.clock_out).getTime() - new Date(r.clock_in).getTime()) / 60000) - (r.break_minutes || 60)
                  : null
                return (
                  <div key={r.id} className="px-5 py-3 flex items-center gap-4">
                    <div className="w-20 text-sm font-medium text-gray-700">{formatDate(r.date)}</div>
                    <div className="flex items-center gap-2 text-sm text-gray-600 flex-1">
                      <span className="font-medium">{formatTime(r.clock_in)}</span>
                      <span className="text-gray-300">→</span>
                      <span className="font-medium">{formatTime(r.clock_out)}</span>
                    </div>
                    {workMin !== null && workMin > 0 && (
                      <div className="text-xs text-gray-500">{formatHours(workMin)}</div>
                    )}
                    {(r.overtime_minutes || 0) > 0 && (
                      <div className="text-xs text-orange-500 font-medium">
                        残業 {formatHours(r.overtime_minutes)}
                      </div>
                    )}
                    {r.note && <div className="text-xs text-gray-400 truncate max-w-24">{r.note}</div>}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'correction' && (
        <div>
          <p className="text-sm text-gray-500 mb-4">打刻間違いがあった日を選んで修正申請してください。</p>
          <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
            <div className="divide-y divide-gray-50">
              {records.map(r => (
                <div key={r.id} className="px-5 py-3 flex items-center gap-4">
                  <div className="w-20 text-sm font-medium text-gray-700">{formatDate(r.date)}</div>
                  <div className="flex items-center gap-2 text-sm text-gray-600 flex-1">
                    <span>{formatTime(r.clock_in)}</span>
                    <span className="text-gray-300">→</span>
                    <span>{formatTime(r.clock_out)}</span>
                  </div>
                  <button onClick={() => {
                    setCorrectionTarget(r)
                    setCorrectionForm({
                      clock_in: formatTime(r.clock_in).replace('--:--', ''),
                      clock_out: formatTime(r.clock_out).replace('--:--', ''),
                      reason: ''
                    })
                    setShowCorrection(true)
                  }} className="text-xs text-blue-600 hover:underline">修正申請</button>
                </div>
              ))}
            </div>
          </div>

          {showCorrection && correctionTarget && (
            <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
              <div className="bg-white rounded-2xl p-6 w-full max-w-sm">
                <h3 className="text-sm font-semibold mb-1">修正申請</h3>
                <p className="text-xs text-gray-500 mb-4">{formatDate(correctionTarget.date)}</p>
                <form onSubmit={submitCorrection} className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">出勤時刻（修正後）</label>
                      <input type="time" value={correctionForm.clock_in}
                        onChange={e => setCorrectionForm(f => ({ ...f, clock_in: e.target.value }))}
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                    </div>
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">退勤時刻（修正後）</label>
                      <input type="time" value={correctionForm.clock_out}
                        onChange={e => setCorrectionForm(f => ({ ...f, clock_out: e.target.value }))}
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">修正理由</label>
                    <input value={correctionForm.reason}
                      onChange={e => setCorrectionForm(f => ({ ...f, reason: e.target.value }))}
                      placeholder="例：打刻忘れ" required
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                  </div>
                  <div className="flex gap-2 pt-1">
                    <button type="submit" className="flex-1 bg-blue-600 text-white rounded-lg py-2 text-sm font-medium">申請</button>
                    <button type="button" onClick={() => setShowCorrection(false)} className="flex-1 bg-gray-100 text-gray-600 rounded-lg py-2 text-sm font-medium">キャンセル</button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
