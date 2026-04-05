'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'

type Template = {
  id: string
  name: string
  period: string
  year: number
  is_active: boolean
}

type EvalItem = {
  id: string
  pillar: string
  job_type: string
  category: string
  item_text: string
  max_score: number
  sort_order: number
}

type Summary = {
  id: string
  score_360: number
  score_performance: number
  score_mbo: number
  total_score: number
  rank: string | null
  status: string
}

const RANK_CONFIG: Record<string, { label: string; color: string; grade: string }> = {
  S: { label: 'S（90〜100）', color: 'bg-yellow-100 text-yellow-800', grade: '＋4号' },
  A: { label: 'A（75〜89）', color: 'bg-blue-100 text-blue-800', grade: '＋2号' },
  B: { label: 'B（60〜74）', color: 'bg-green-100 text-green-800', grade: '±0号' },
  C: { label: 'C（59以下）', color: 'bg-gray-100 text-gray-700', grade: '±0号' },
  D: { label: 'D（一発アウト）', color: 'bg-red-100 text-red-700', grade: '－4号' },
}

function calcRank(score: number): string {
  if (score >= 90) return 'S'
  if (score >= 75) return 'A'
  if (score >= 60) return 'B'
  return 'C'
}

export default function EvaluationPage() {
  const [templates, setTemplates] = useState<Template[]>([])
  const [selectedTemplate, setSelectedTemplate] = useState<Template | null>(null)
  const [evalItems, setEvalItems] = useState<EvalItem[]>([])
  const [scores, setScores] = useState<Record<string, number>>({})
  const [summary, setSummary] = useState<Summary | null>(null)
  const [mboRate, setMboRate] = useState('')
  const [showNewTemplate, setShowNewTemplate] = useState(false)
  const [clinicId, setClinicId] = useState<string | null>(null)
  const [userId, setUserId] = useState<string | null>(null)
  const [jobType, setJobType] = useState('office')
  const [loading, setLoading] = useState(true)
  const supabase = createClient()

  const [newTemplate, setNewTemplate] = useState({
    name: '', period: 'upper', year: new Date().getFullYear()
  })

  useEffect(() => { loadData() }, [])

  async function loadData() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    setUserId(user.id)
    const { data: u } = await supabase.from('users').select('clinic_id, job_type').eq('id', user.id).single()
    if (u) { setClinicId(u.clinic_id); setJobType(u.job_type) }

    const { data: tmpl } = await supabase.from('eval_templates').select('*').order('year', { ascending: false })
    if (tmpl) setTemplates(tmpl)
    setLoading(false)
  }

  async function loadEvalItems(jt: string) {
    const { data } = await supabase
      .from('eval_items')
      .select('*')
      .or(`job_type.eq.all,job_type.eq.${jt}`)
      .order('pillar').order('sort_order')
    if (data) setEvalItems(data)
  }

  async function selectTemplate(tmpl: Template) {
    setSelectedTemplate(tmpl)
    await loadEvalItems(jobType)

    if (!userId) return
    const { data: sum } = await supabase
      .from('eval_summary')
      .select('*')
      .eq('template_id', tmpl.id)
      .eq('user_id', userId)
      .single()
    setSummary(sum || null)

    const { data: perf } = await supabase
      .from('eval_performance_scores')
      .select('item_id, score')
      .eq('template_id', tmpl.id)
      .eq('target_user_id', userId)
    const { data: s360 } = await supabase
      .from('eval_360_scores')
      .select('item_id, score')
      .eq('template_id', tmpl.id)
      .eq('target_user_id', userId)
      .eq('evaluator_id', userId)

    const scoreMap: Record<string, number> = {}
    ;[...(perf || []), ...(s360 || [])].forEach(s => { scoreMap[s.item_id] = s.score })
    setScores(scoreMap)
  }

  async function createTemplate(e: React.FormEvent) {
    e.preventDefault()
    if (!clinicId) return
    const label = newTemplate.period === 'upper' ? '上半期' : '下半期'
    await supabase.from('eval_templates').insert({
      clinic_id: clinicId,
      name: `${newTemplate.year}年${label}評価`,
      period: newTemplate.period,
      year: newTemplate.year,
    })
    setShowNewTemplate(false)
    await loadData()
  }

  async function saveScores() {
    if (!selectedTemplate || !userId || !clinicId) return

    const items360 = evalItems.filter(i => i.pillar === 'team360')
    const itemsPerf = evalItems.filter(i => i.pillar === 'performance')

    // 360度スコア保存
    for (const item of items360) {
      if (!scores[item.id]) continue
      await supabase.from('eval_360_scores').upsert({
        clinic_id: clinicId, template_id: selectedTemplate.id,
        target_user_id: userId, evaluator_id: userId,
        item_id: item.id, score: scores[item.id],
      }, { onConflict: 'template_id,target_user_id,evaluator_id,item_id' })
    }

    // 実務スコア保存
    for (const item of itemsPerf) {
      if (!scores[item.id]) continue
      await supabase.from('eval_performance_scores').upsert({
        clinic_id: clinicId, template_id: selectedTemplate.id,
        target_user_id: userId, evaluator_id: userId,
        item_id: item.id, score: scores[item.id],
      }, { onConflict: 'template_id,target_user_id,item_id' })
    }

    // スコア計算
    const score360 = items360.reduce((s, i) => s + (scores[i.id] || 0), 0)
    const scorePerf = itemsPerf.reduce((s, i) => s + (scores[i.id] || 0), 0)

    // MBOスコア計算
    const rate = parseInt(mboRate) || 0
    let scoreMbo = 6
    if (rate >= 120) scoreMbo = 30
    else if (rate >= 100) scoreMbo = 24
    else if (rate >= 80) scoreMbo = 18
    else if (rate >= 50) scoreMbo = 12

    // 360度は30点満点に換算（10項目×5点=50点 → 30点換算）
    const score360Converted = Math.round((score360 / (items360.length * 5)) * 30)
    // 実務は40点満点に換算（8項目×5点=40点 → そのまま）
    const scorePerfConverted = Math.min(scorePerf, 40)
    const total = score360Converted + scorePerfConverted + scoreMbo
    const rank = calcRank(total)

    await supabase.from('eval_summary').upsert({
      clinic_id: clinicId, template_id: selectedTemplate.id, user_id: userId,
      score_360: score360Converted, score_performance: scorePerfConverted,
      score_mbo: scoreMbo, total_score: total, rank,
      status: 'submitted',
    }, { onConflict: 'template_id,user_id' })

    await selectTemplate(selectedTemplate)
  }

  const items360 = evalItems.filter(i => i.pillar === 'team360')
  const itemsPerf = evalItems.filter(i => i.pillar === 'performance')
  const currentTotal = summary?.total_score || 0
  const currentRank = summary?.rank || null

  if (loading) return <div className="p-6 text-sm text-gray-400">読み込み中...</div>

  return (
    <div className="p-6 max-w-3xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-bold text-gray-900">人事評価（ゆうゆうシステム）</h2>
        <button onClick={() => setShowNewTemplate(true)}
          className="bg-blue-600 text-white text-sm px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors">
          ＋ 評価期間作成
        </button>
      </div>

      {/* 新規テンプレート */}
      {showNewTemplate && (
        <div className="bg-white rounded-2xl border border-gray-200 p-5 mb-6">
          <form onSubmit={createTemplate} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-gray-500 mb-1">年度</label>
                <input type="number" value={newTemplate.year}
                  onChange={e => setNewTemplate(f => ({ ...f, year: parseInt(e.target.value) }))}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">期</label>
                <select value={newTemplate.period}
                  onChange={e => setNewTemplate(f => ({ ...f, period: e.target.value }))}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
                  <option value="upper">上半期（6月ボーナス）</option>
                  <option value="lower">下半期（12月ボーナス）</option>
                </select>
              </div>
            </div>
            <div className="flex gap-2">
              <button type="submit" className="flex-1 bg-blue-600 text-white rounded-lg py-2 text-sm font-medium">作成</button>
              <button type="button" onClick={() => setShowNewTemplate(false)} className="flex-1 bg-gray-100 text-gray-600 rounded-lg py-2 text-sm font-medium">キャンセル</button>
            </div>
          </form>
        </div>
      )}

      {/* テンプレート一覧 */}
      {!selectedTemplate && (
        <div className="space-y-3">
          {templates.length === 0 ? (
            <div className="bg-white rounded-2xl border border-gray-200 p-8 text-center text-sm text-gray-400">
              評価期間を作成してください
            </div>
          ) : templates.map(t => (
            <button key={t.id} onClick={() => selectTemplate(t)}
              className="w-full bg-white rounded-2xl border border-gray-200 p-4 text-left hover:border-blue-300 transition-colors">
              <div className="font-medium text-gray-900">{t.name}</div>
              <div className="text-xs text-gray-400 mt-0.5">{t.period === 'upper' ? '上半期' : '下半期'} · {t.year}年</div>
            </button>
          ))}
        </div>
      )}

      {/* 評価フォーム */}
      {selectedTemplate && (
        <div>
          <button onClick={() => setSelectedTemplate(null)} className="text-sm text-blue-600 hover:underline mb-4 flex items-center gap-1">
            ← 評価期間一覧
          </button>
          <h3 className="font-semibold text-gray-900 mb-4">{selectedTemplate.name}</h3>

          {/* 現在のスコア */}
          {summary && (
            <div className="bg-white rounded-2xl border border-gray-200 p-5 mb-6">
              <div className="flex items-center justify-between mb-3">
                <div className="text-sm font-semibold text-gray-700">現在のスコア</div>
                {currentRank && (
                  <span className={`text-sm font-bold px-3 py-1 rounded-full ${RANK_CONFIG[currentRank]?.color}`}>
                    {currentRank}ランク {RANK_CONFIG[currentRank]?.grade}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-4 gap-3 text-center">
                <div>
                  <div className="text-xs text-gray-400">①360度</div>
                  <div className="text-xl font-bold text-gray-900">{summary.score_360}<span className="text-xs text-gray-400">/30</span></div>
                </div>
                <div>
                  <div className="text-xs text-gray-400">②実務</div>
                  <div className="text-xl font-bold text-gray-900">{summary.score_performance}<span className="text-xs text-gray-400">/40</span></div>
                </div>
                <div>
                  <div className="text-xs text-gray-400">③MBO</div>
                  <div className="text-xl font-bold text-gray-900">{summary.score_mbo}<span className="text-xs text-gray-400">/30</span></div>
                </div>
                <div>
                  <div className="text-xs text-gray-400">合計</div>
                  <div className="text-xl font-bold text-blue-600">{summary.total_score}<span className="text-xs text-gray-400">/100</span></div>
                </div>
              </div>
            </div>
          )}

          {/* ①360度評価 */}
          <div className="bg-white rounded-2xl border border-gray-200 p-5 mb-4">
            <h4 className="text-sm font-semibold text-gray-700 mb-4">① 360度・チーム連携評価（30点）</h4>
            <div className="space-y-4">
              {items360.map(item => (
                <div key={item.id}>
                  <div className="text-xs text-gray-600 mb-2">{item.item_text}</div>
                  <div className="flex gap-2">
                    {[1, 2, 3, 4, 5].map(n => (
                      <button key={n} type="button"
                        onClick={() => setScores(s => ({ ...s, [item.id]: n }))}
                        className={`flex-1 py-1.5 rounded-lg text-sm font-medium transition-colors border ${scores[item.id] === n ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-400 border-gray-200 hover:border-blue-300'}`}>
                        {n}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* ②実務評価 */}
          <div className="bg-white rounded-2xl border border-gray-200 p-5 mb-4">
            <h4 className="text-sm font-semibold text-gray-700 mb-4">② 実務・正確性評価（40点）</h4>
            <div className="space-y-4">
              {itemsPerf.map(item => (
                <div key={item.id}>
                  <div className="text-xs text-gray-600 mb-2">{item.item_text}</div>
                  <div className="flex gap-2">
                    {[1, 2, 3, 4, 5].map(n => (
                      <button key={n} type="button"
                        onClick={() => setScores(s => ({ ...s, [item.id]: n }))}
                        className={`flex-1 py-1.5 rounded-lg text-sm font-medium transition-colors border ${scores[item.id] === n ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-400 border-gray-200 hover:border-blue-300'}`}>
                        {n}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* ③MBO */}
          <div className="bg-white rounded-2xl border border-gray-200 p-5 mb-6">
            <h4 className="text-sm font-semibold text-gray-700 mb-2">③ MBO達成率（30点）</h4>
            <p className="text-xs text-gray-400 mb-3">目標に対する達成率（%）を入力してください</p>
            <input type="number" value={mboRate} onChange={e => setMboRate(e.target.value)}
              placeholder="例：85"
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 mb-3" />
            <div className="grid grid-cols-2 gap-2 text-xs text-gray-500">
              {[['120%以上', '30点'], ['100〜119%', '24点'], ['80〜99%', '18点'], ['50〜79%', '12点']].map(([r, p]) => (
                <div key={r} className="flex justify-between bg-gray-50 rounded-lg px-3 py-1.5">
                  <span>{r}</span><span className="font-medium">{p}</span>
                </div>
              ))}
            </div>
          </div>

          <button onClick={saveScores}
            className="w-full bg-blue-600 text-white rounded-xl py-3 font-medium hover:bg-blue-700 transition-colors">
            スコアを保存・集計
          </button>
        </div>
      )}
    </div>
  )
}
