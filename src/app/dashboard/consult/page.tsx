'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'

const CATEGORIES = [
  { key: 'general', label: '医療事務全般', color: 'bg-blue-100 text-blue-700', email: 'r.uemura.hearttoheart@gmail.com' },
  { key: 'internal', label: '内科コンサル', color: 'bg-green-100 text-green-700', email: 'ds110772@gmail.com' },
  { key: 'psychiatry', label: '精神科コンサル', color: 'bg-purple-100 text-purple-700', email: 'kazukifunai@gmail.com' },
  { key: 'dermatology', label: '皮膚科コンサル', color: 'bg-pink-100 text-pink-700', email: '' },
  { key: 'pension', label: '障害者年金チェック', color: 'bg-orange-100 text-orange-700', email: 'kazukifunai@gmail.com' },
  { key: 'labor', label: '社労士相談', color: 'bg-yellow-100 text-yellow-700', email: 'y.matsuoka.sr@gmail.com' },
]

const URGENCY = ['通常', '急ぎ', '緊急']
const STATUS_COLORS: Record<string, string> = {
  '依頼済': 'bg-blue-100 text-blue-700',
  '対応中': 'bg-orange-100 text-orange-700',
  '完了': 'bg-green-100 text-green-700',
  'キャンセル': 'bg-gray-100 text-gray-500',
}

type ConsultRequest = {
  id: string
  category: string
  requester_name: string
  patient_name: string | null
  patient_id: string | null
  content: string
  urgency: string
  status: string
  created_at: string
}

const initForm = {
  category: 'general',
  requester_name: '',
  patient_name: '',
  patient_id: '',
  patient_age: '',
  patient_gender: '',
  birthdate: '',
  chief_complaint: '',
  medical_history: '',
  past_history: '',
  medication: '',
  vitals: '',
  content: '',
  urgency: '通常',
  location: '',
  onset_date: '',
  symptom_progress: '',
  has_image: false,
  pension_type: '',
  diagnosis: '',
  check_content: '',
  deadline: '',
  note: '',
}

export default function ConsultPage() {
  const [requests, setRequests] = useState<ConsultRequest[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [clinicId, setClinicId] = useState<string | null>(null)
  const [userId, setUserId] = useState<string | null>(null)
  const [userName, setUserName] = useState('')
  const [form, setForm] = useState({ ...initForm })
  const [filterCategory, setFilterCategory] = useState('all')
  const [filterStatus, setFilterStatus] = useState('all')
  const supabase = createClient()

  useEffect(() => { loadData() }, [])

  async function loadData() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    setUserId(user.id)
    const { data: u } = await supabase.from('users').select('clinic_id, name').eq('id', user.id).single()
    if (u) { setClinicId(u.clinic_id); setUserName(u.name); setForm(f => ({ ...f, requester_name: u.name })) }

    const { data } = await supabase.from('consult_requests')
      .select('*').order('created_at', { ascending: false })
    if (data) setRequests(data)
    setLoading(false)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!clinicId || !userId) return

    await supabase.from('consult_requests').insert({
      clinic_id: clinicId,
      requested_by: userId,
      category: form.category,
      requester_name: form.requester_name,
      patient_name: form.patient_name || null,
      patient_id: form.patient_id || null,
      patient_age: form.patient_age ? parseInt(form.patient_age) : null,
      patient_gender: form.patient_gender || null,
      birthdate: form.birthdate || null,
      chief_complaint: form.chief_complaint || null,
      medical_history: form.medical_history || null,
      past_history: form.past_history || null,
      medication: form.medication || null,
      vitals: form.vitals || null,
      content: form.content,
      urgency: form.urgency,
      location: form.location || null,
      onset_date: form.onset_date || null,
      symptom_progress: form.symptom_progress || null,
      has_image: form.has_image,
      pension_type: form.pension_type || null,
      diagnosis: form.diagnosis || null,
      check_content: form.check_content || null,
      deadline: form.deadline || null,
      note: form.note || null,
      status: '依頼済',
    })

    setShowForm(false)
    setForm({ ...initForm, requester_name: userName, patient_id: '' })
    await loadData()
  }

  async function updateStatus(id: string, status: string) {
    await supabase.from('consult_requests').update({ status }).eq('id', id)
    await loadData()
  }

  const displayRequests = requests
    .filter(r => filterCategory === 'all' || r.category === filterCategory)
    .filter(r => filterStatus === 'all' || r.status === filterStatus)

  const getCategoryLabel = (key: string) => CATEGORIES.find(c => c.key === key)?.label || key
  const getCategoryColor = (key: string) => CATEGORIES.find(c => c.key === key)?.color || 'bg-gray-100 text-gray-600'

  const selectedCategory = CATEGORIES.find(c => c.key === form.category)

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="bg-white border-b border-gray-200 px-6 py-4">
        <div className="max-w-3xl mx-auto flex items-center justify-between">
          <div>
            <a href="/dashboard" className="text-sm text-blue-500 hover:underline">← ダッシュボード</a>
            <h2 className="text-xl font-bold text-gray-900 mt-1">医療コンサルト依頼</h2>
          </div>
          <button onClick={() => setShowForm(!showForm)}
            className="bg-blue-600 text-white text-sm px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors">
            ＋ 新規依頼
          </button>
        </div>
      </div>

      <div className="p-6 max-w-3xl mx-auto">

        {/* カテゴリ選択（新規依頼前） */}
        {showForm && (
          <div className="bg-white rounded-2xl border border-gray-200 p-5 mb-6">
            <h3 className="text-sm font-semibold text-gray-700 mb-4">新規コンサルト依頼</h3>
            <form onSubmit={handleSubmit} className="space-y-4">

              {/* カテゴリ */}
              <div>
                <label className="block text-xs text-gray-500 mb-2">依頼カテゴリ</label>
                <div className="grid grid-cols-2 gap-2">
                  {CATEGORIES.map(c => (
                    <button key={c.key} type="button"
                      onClick={() => setForm(f => ({ ...f, category: c.key }))}
                      className={`py-2 px-3 rounded-lg text-sm font-medium transition-colors text-left ${form.category === c.key ? c.color + ' ring-2 ring-offset-1 ring-blue-400' : 'bg-gray-100 text-gray-600'}`}>
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 共通：依頼者名 */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-gray-500 mb-1">依頼者名</label>
                  <input value={form.requester_name} onChange={e => setForm(f => ({ ...f, requester_name: e.target.value }))}
                    required className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                </div>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">患者名</label>
                  <input value={form.patient_name} onChange={e => setForm(f => ({ ...f, patient_name: e.target.value }))}
                    placeholder="任意" className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                </div>
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">患者ID</label>
                <input value={form.patient_id} onChange={e => setForm(f => ({ ...f, patient_id: e.target.value }))}
                  placeholder="カルテ番号など（任意）" className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>

              {/* 内科・精神科コンサル専用 */}
              {(form.category === 'internal' || form.category === 'psychiatry') && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">年齢</label>
                      <input type="number" value={form.patient_age} onChange={e => setForm(f => ({ ...f, patient_age: e.target.value }))}
                        placeholder="歳" className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                    </div>
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">性別</label>
                      <select value={form.patient_gender} onChange={e => setForm(f => ({ ...f, patient_gender: e.target.value }))}
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
                        <option value="">選択</option>
                        <option>男性</option><option>女性</option><option>その他</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">主訴</label>
                    <input value={form.chief_complaint} onChange={e => setForm(f => ({ ...f, chief_complaint: e.target.value }))}
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">現病歴</label>
                    <textarea value={form.medical_history} onChange={e => setForm(f => ({ ...f, medical_history: e.target.value }))}
                      rows={2} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">既往歴</label>
                      <input value={form.past_history} onChange={e => setForm(f => ({ ...f, past_history: e.target.value }))}
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                    </div>
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">服薬状況</label>
                      <input value={form.medication} onChange={e => setForm(f => ({ ...f, medication: e.target.value }))}
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                    </div>
                  </div>
                  {form.category === 'internal' && (
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">バイタルサイン</label>
                      <input value={form.vitals} onChange={e => setForm(f => ({ ...f, vitals: e.target.value }))}
                        placeholder="BP: / HR: / SpO2: / BT:" className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                    </div>
                  )}
                </>
              )}

              {/* 皮膚科専用 */}
              {form.category === 'dermatology' && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">部位</label>
                      <input value={form.location} onChange={e => setForm(f => ({ ...f, location: e.target.value }))}
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                    </div>
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">発症時期</label>
                      <input value={form.onset_date} onChange={e => setForm(f => ({ ...f, onset_date: e.target.value }))}
                        placeholder="例：1週間前" className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">症状の経過</label>
                    <textarea value={form.symptom_progress} onChange={e => setForm(f => ({ ...f, symptom_progress: e.target.value }))}
                      rows={2} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                  </div>
                  <div className="flex items-center gap-2">
                    <input type="checkbox" id="has_image" checked={form.has_image}
                      onChange={e => setForm(f => ({ ...f, has_image: e.target.checked }))} className="rounded" />
                    <label htmlFor="has_image" className="text-sm text-gray-600">画像あり</label>
                  </div>
                </>
              )}

              {/* 障害者年金・社労士専用 */}
              {(form.category === 'pension' || form.category === 'labor') && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">生年月日</label>
                      <input type="date" value={form.birthdate} onChange={e => setForm(f => ({ ...f, birthdate: e.target.value }))}
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                    </div>
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">年金種別</label>
                      <select value={form.pension_type} onChange={e => setForm(f => ({ ...f, pension_type: e.target.value }))}
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
                        <option value="">選択</option>
                        <option>国民年金</option><option>厚生年金</option><option>共済年金</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">診断名</label>
                    <input value={form.diagnosis} onChange={e => setForm(f => ({ ...f, diagnosis: e.target.value }))}
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                  </div>
                  {form.category === 'pension' && (
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">チェック内容</label>
                      <textarea value={form.check_content} onChange={e => setForm(f => ({ ...f, check_content: e.target.value }))}
                        rows={2} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                    </div>
                  )}
                </>
              )}

              {/* 医療事務全般 */}
              {form.category === 'general' && (
                <div>
                  <label className="block text-xs text-gray-500 mb-1">期限</label>
                  <input type="date" value={form.deadline} onChange={e => setForm(f => ({ ...f, deadline: e.target.value }))}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                </div>
              )}

              {/* 共通：依頼内容・緊急度 */}
              <div>
                <label className="block text-xs text-gray-500 mb-1">依頼内容 <span className="text-red-500">*</span></label>
                <textarea value={form.content} onChange={e => setForm(f => ({ ...f, content: e.target.value }))}
                  rows={3} required className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>

              {(form.category === 'internal' || form.category === 'psychiatry' || form.category === 'dermatology') && (
                <div>
                  <label className="block text-xs text-gray-500 mb-2">緊急度</label>
                  <div className="flex gap-2">
                    {URGENCY.map(u => (
                      <button key={u} type="button" onClick={() => setForm(f => ({ ...f, urgency: u }))}
                        className={`flex-1 py-2 rounded-lg text-sm font-medium transition-colors ${form.urgency === u ?
                          u === '緊急' ? 'bg-red-500 text-white' : u === '急ぎ' ? 'bg-orange-400 text-white' : 'bg-blue-600 text-white'
                          : 'bg-gray-100 text-gray-500'}`}>
                        {u}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs text-gray-500 mb-1">備考（任意）</label>
                <input value={form.note} onChange={e => setForm(f => ({ ...f, note: e.target.value }))}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>

              {selectedCategory?.email && (
                <div className="bg-blue-50 rounded-lg px-3 py-2 text-xs text-blue-600">
                  送信先：{selectedCategory.email}
                </div>
              )}

              <div className="flex gap-2 pt-1">
                <button type="submit" className="flex-1 bg-blue-600 text-white rounded-lg py-2 text-sm font-medium hover:bg-blue-700 transition-colors">依頼送信</button>
                <button type="button" onClick={() => setShowForm(false)} className="flex-1 bg-gray-100 text-gray-600 rounded-lg py-2 text-sm font-medium">キャンセル</button>
              </div>
            </form>
          </div>
        )}

        {/* フィルター */}
        <div className="flex gap-2 mb-4 flex-wrap">
          <select value={filterCategory} onChange={e => setFilterCategory(e.target.value)}
            className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
            <option value="all">全カテゴリ</option>
            {CATEGORIES.map(c => <option key={c.key} value={c.key}>{c.label}</option>)}
          </select>
          <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)}
            className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
            <option value="all">全ステータス</option>
            {Object.keys(STATUS_COLORS).map(s => <option key={s}>{s}</option>)}
          </select>
        </div>

        {/* 依頼一覧 */}
        <div className="space-y-3">
          {loading ? (
            <div className="text-center text-sm text-gray-400 py-8">読み込み中...</div>
          ) : displayRequests.length === 0 ? (
            <div className="bg-white rounded-2xl border border-gray-200 p-8 text-center text-sm text-gray-400">
              依頼がありません
            </div>
          ) : displayRequests.map(r => (
            <div key={r.id} className="bg-white rounded-2xl border border-gray-200 p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${getCategoryColor(r.category)}`}>
                      {getCategoryLabel(r.category)}
                    </span>
                    {r.urgency && r.urgency !== '通常' && (
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${r.urgency === '緊急' ? 'bg-red-100 text-red-700' : 'bg-orange-100 text-orange-700'}`}>
                        {r.urgency}
                      </span>
                    )}
                  </div>
                  <div className="text-sm font-medium text-gray-800">{r.content}</div>
                  <div className="text-xs text-gray-400 mt-1">
                    依頼者：{r.requester_name}
                    {r.patient_name && ` ／ 患者：${r.patient_name}`}
                    {r.patient_id && ` ／ ID：${r.patient_id}`}
                    {' ／ '}{new Date(r.created_at).toLocaleDateString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                  </div>
                </div>
                <div className="flex flex-col items-end gap-2">
                  <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${STATUS_COLORS[r.status] || 'bg-gray-100 text-gray-600'}`}>
                    {r.status}
                  </span>
                  <select value={r.status}
                    onChange={e => updateStatus(r.id, e.target.value)}
                    className="text-xs border border-gray-200 rounded-lg px-2 py-1 focus:outline-none focus:ring-1 focus:ring-blue-400">
                    {Object.keys(STATUS_COLORS).map(s => <option key={s}>{s}</option>)}
                  </select>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
