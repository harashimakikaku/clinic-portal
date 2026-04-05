'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'

type Item = {
  id: string
  name: string
  category: string | null
  unit: string
  stock_quantity: number
  reorder_threshold: number
  location: string | null
  is_active: boolean
}

type Location = {
  id: string
  name: string
  type: string
}

const CATEGORIES = [
  '衛生材料・消耗品',
  '注射・採血・点滴関連',
  '創傷・処置関連',
  '経管・ストーマ関連',
  '薬品・輸液',
  '診察・検査用具',
  '感染対策',
  '事務消耗品',
  'その他'
]

const DEFAULT_LOCATIONS = [
  { name: '本院（Dr.forceクリニック）', type: '本院' },
  { name: '施設A', type: '訪問先施設' },
  { name: '施設B', type: '訪問先施設' },
  { name: '往診車1号', type: '往診車' },
  { name: '往診車2号', type: '往診車' },
]

export default function InventoryPage() {
  const [items, setItems] = useState<Item[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [showTransaction, setShowTransaction] = useState<Item | null>(null)
  const [clinicId, setClinicId] = useState<string | null>(null)
  const [userId, setUserId] = useState<string | null>(null)
  const [filter, setFilter] = useState<'all' | 'low'>('all')
  const [categoryFilter, setCategoryFilter] = useState<string>('all')
  const [tab, setTab] = useState<'stock' | 'log'>('stock')
  const [logs, setLogs] = useState<any[]>([])
  const supabase = createClient()

  const [form, setForm] = useState({
    name: '', category: '衛生材料・消耗品', unit: '個',
    stock_quantity: '0', reorder_threshold: '10', location: '本院（Dr.forceクリニック）',
  })
  const [txForm, setTxForm] = useState({
    type: 'out', quantity: '1', note: '', expiry_date: '', from_location: '', to_location: ''
  })

  useEffect(() => { loadData() }, [])

  async function loadData() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    setUserId(user.id)
    const { data: u } = await supabase.from('users').select('clinic_id').eq('id', user.id).single()
    if (u) setClinicId(u.clinic_id)

    const { data } = await supabase.from('inventory_items')
      .select('*').eq('is_active', true).order('category').order('name')
    if (data) setItems(data)

    const { data: logData } = await supabase.from('inventory_transactions')
      .select('*, inventory_items(name, unit)')
      .order('created_at', { ascending: false })
      .limit(50)
    if (logData) setLogs(logData)

    setLoading(false)
  }

  async function handleAddItem(e: React.FormEvent) {
    e.preventDefault()
    if (!clinicId) return
    await supabase.from('inventory_items').insert({
      clinic_id: clinicId,
      name: form.name, category: form.category, unit: form.unit,
      stock_quantity: parseInt(form.stock_quantity),
      reorder_threshold: parseInt(form.reorder_threshold),
      location: form.location || null,
    })
    setShowForm(false)
    setForm({ name: '', category: '衛生材料・消耗品', unit: '個', stock_quantity: '0', reorder_threshold: '10', location: '本院（Dr.forceクリニック）' })
    await loadData()
  }

  async function handleTransaction(e: React.FormEvent) {
    e.preventDefault()
    if (!clinicId || !userId || !showTransaction) return
    const qty = parseInt(txForm.quantity)
    const delta = txForm.type === 'in' ? qty : txForm.type === 'out' ? -qty : 0

    await supabase.from('inventory_transactions').insert({
      clinic_id: clinicId, item_id: showTransaction.id,
      type: txForm.type, quantity: qty,
      expiry_date: txForm.expiry_date || null,
      note: txForm.type === 'transfer'
        ? `${txForm.from_location} → ${txForm.to_location}`
        : txForm.note || null,
      recorded_by: userId,
    })
    await supabase.from('inventory_items').update({
      stock_quantity: Math.max(0, showTransaction.stock_quantity + delta)
    }).eq('id', showTransaction.id)

    setShowTransaction(null)
    setTxForm({ type: 'out', quantity: '1', note: '', expiry_date: '', from_location: '', to_location: '' })
    await loadData()
  }

  async function quickOut(item: Item) {
    if (!clinicId || !userId) return
    if (item.stock_quantity <= 0) { alert('在庫がありません'); return }
    await supabase.from('inventory_transactions').insert({
      clinic_id: clinicId, item_id: item.id,
      type: 'out', quantity: 1, note: 'ワンタップ出庫', recorded_by: userId,
    })
    await supabase.from('inventory_items').update({
      stock_quantity: item.stock_quantity - 1
    }).eq('id', item.id)
    await loadData()
  }

  const categories = ['all', ...Array.from(new Set(items.map(i => i.category || 'その他')))]
  const displayItems = items
    .filter(i => filter === 'all' || i.stock_quantity <= i.reorder_threshold)
    .filter(i => categoryFilter === 'all' || i.category === categoryFilter)
  const lowCount = items.filter(i => i.stock_quantity <= i.reorder_threshold).length

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-bold text-gray-900">在庫管理</h2>
        <button onClick={() => setShowForm(!showForm)}
          className="bg-blue-600 text-white text-sm px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors">
          ＋ 品目追加
        </button>
      </div>

      {/* アラート */}
      {lowCount > 0 && (
        <div className="bg-orange-50 border border-orange-200 rounded-xl p-4 mb-5 flex items-center justify-between">
          <div>
            <div className="text-sm font-semibold text-orange-700">⚠️ 発注が必要な品目：{lowCount}件</div>
            <div className="text-xs text-orange-500 mt-0.5">在庫数が発注点を下回っています</div>
          </div>
          <button onClick={() => setFilter(f => f === 'low' ? 'all' : 'low')}
            className={`text-xs px-3 py-1.5 rounded-lg font-medium transition-colors ${filter === 'low' ? 'bg-orange-200 text-orange-800' : 'bg-orange-100 text-orange-700'}`}>
            {filter === 'low' ? '全て表示' : '要発注のみ'}
          </button>
        </div>
      )}

      {/* タブ */}
      <div className="flex gap-1 bg-gray-100 rounded-xl p-1 mb-5">
        <button onClick={() => setTab('stock')}
          className={`flex-1 py-2 rounded-lg text-sm font-medium transition-colors ${tab === 'stock' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'}`}>
          在庫一覧
        </button>
        <button onClick={() => setTab('log')}
          className={`flex-1 py-2 rounded-lg text-sm font-medium transition-colors ${tab === 'log' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'}`}>
          入出庫ログ
        </button>
      </div>

      {/* 品目追加フォーム */}
      {showForm && (
        <div className="bg-white rounded-2xl border border-gray-200 p-5 mb-5">
          <h3 className="text-sm font-semibold text-gray-700 mb-4">品目追加</h3>
          <form onSubmit={handleAddItem} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-gray-500 mb-1">品目名</label>
                <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  placeholder="例：アルコール綿（パック）" required
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">カテゴリ</label>
                <select value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
                  {CATEGORIES.map(c => <option key={c}>{c}</option>)}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-gray-500 mb-1">単位</label>
                <input value={form.unit} onChange={e => setForm(f => ({ ...f, unit: e.target.value }))}
                  placeholder="個・箱・パック"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">現在庫数</label>
                <input type="number" value={form.stock_quantity}
                  onChange={e => setForm(f => ({ ...f, stock_quantity: e.target.value }))}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">発注点</label>
                <input type="number" value={form.reorder_threshold}
                  onChange={e => setForm(f => ({ ...f, reorder_threshold: e.target.value }))}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">保管拠点</label>
              <select value={form.location} onChange={e => setForm(f => ({ ...f, location: e.target.value }))}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
                {DEFAULT_LOCATIONS.map(l => <option key={l.name}>{l.name}</option>)}
              </select>
            </div>
            <div className="flex gap-2 pt-1">
              <button type="submit" className="flex-1 bg-blue-600 text-white rounded-lg py-2 text-sm font-medium hover:bg-blue-700 transition-colors">追加</button>
              <button type="button" onClick={() => setShowForm(false)} className="flex-1 bg-gray-100 text-gray-600 rounded-lg py-2 text-sm font-medium">キャンセル</button>
            </div>
          </form>
        </div>
      )}

      {/* 入出庫モーダル */}
      {showTransaction && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-sm">
            <h3 className="text-sm font-semibold text-gray-900 mb-1">入出庫記録</h3>
            <p className="text-xs text-gray-500 mb-4">{showTransaction.name}（現在：{showTransaction.stock_quantity}{showTransaction.unit}）</p>
            <form onSubmit={handleTransaction} className="space-y-3">
              <div className="flex gap-2">
                {[
                  { key: 'in', label: '入庫' },
                  { key: 'out', label: '出庫' },
                  { key: 'transfer', label: '拠点間移動' },
                  { key: 'adjust', label: '棚卸調整' },
                ].map(t => (
                  <button key={t.key} type="button"
                    onClick={() => setTxForm(f => ({ ...f, type: t.key }))}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-medium transition-colors ${txForm.type === t.key ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-500'}`}>
                    {t.label}
                  </button>
                ))}
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">数量</label>
                <input type="number" min="1" value={txForm.quantity}
                  onChange={e => setTxForm(f => ({ ...f, quantity: e.target.value }))}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              {txForm.type === 'in' && (
                <div>
                  <label className="block text-xs text-gray-500 mb-1">使用期限</label>
                  <input type="date" value={txForm.expiry_date}
                    onChange={e => setTxForm(f => ({ ...f, expiry_date: e.target.value }))}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                </div>
              )}
              {txForm.type === 'transfer' && (
                <>
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">移動元</label>
                    <select value={txForm.from_location}
                      onChange={e => setTxForm(f => ({ ...f, from_location: e.target.value }))}
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
                      <option value="">選択</option>
                      {DEFAULT_LOCATIONS.map(l => <option key={l.name}>{l.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">移動先</label>
                    <select value={txForm.to_location}
                      onChange={e => setTxForm(f => ({ ...f, to_location: e.target.value }))}
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
                      <option value="">選択</option>
                      {DEFAULT_LOCATIONS.map(l => <option key={l.name}>{l.name}</option>)}
                    </select>
                  </div>
                </>
              )}
              {txForm.type !== 'transfer' && (
                <div>
                  <label className="block text-xs text-gray-500 mb-1">メモ</label>
                  <input value={txForm.note} onChange={e => setTxForm(f => ({ ...f, note: e.target.value }))}
                    placeholder="任意"
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                </div>
              )}
              <div className="flex gap-2 pt-1">
                <button type="submit" className="flex-1 bg-blue-600 text-white rounded-lg py-2 text-sm font-medium">記録</button>
                <button type="button" onClick={() => setShowTransaction(null)} className="flex-1 bg-gray-100 text-gray-600 rounded-lg py-2 text-sm font-medium">キャンセル</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {tab === 'stock' && (
        <>
          {/* カテゴリフィルター */}
          <div className="flex gap-2 mb-4 flex-wrap">
            {categories.map(c => (
              <button key={c} onClick={() => setCategoryFilter(c)}
                className={`text-xs px-3 py-1.5 rounded-full font-medium transition-colors ${categoryFilter === c ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
                {c === 'all' ? 'すべて' : c}
              </button>
            ))}
          </div>

          {/* 品目一覧 */}
          <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
            <div className="px-5 py-3 border-b border-gray-100 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-gray-700">
                品目一覧 {filter === 'low' ? `（要発注：${lowCount}件）` : `（${displayItems.length}件）`}
              </h3>
            </div>
            {loading ? (
              <div className="p-6 text-center text-sm text-gray-400">読み込み中...</div>
            ) : displayItems.length === 0 ? (
              <div className="p-6 text-center text-sm text-gray-400">品目がありません</div>
            ) : (
              <div className="divide-y divide-gray-50">
                {displayItems.map(item => {
                  const isLow = item.stock_quantity <= item.reorder_threshold
                  return (
                    <div key={item.id} className="px-5 py-3 flex items-center gap-3">
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-gray-800">{item.name}</span>
                          {isLow && <span className="text-xs bg-orange-100 text-orange-600 px-1.5 py-0.5 rounded font-medium">⚠ 発注必要</span>}
                        </div>
                        <div className="text-xs text-gray-400 mt-0.5">
                          {item.category}{item.location ? ` ・ ${item.location}` : ''}
                        </div>
                      </div>
                      <div className="text-right mr-2">
                        <div className={`text-lg font-bold ${isLow ? 'text-orange-500' : 'text-gray-800'}`}>
                          {item.stock_quantity}<span className="text-xs font-normal text-gray-400 ml-0.5">{item.unit}</span>
                        </div>
                        <div className="text-xs text-gray-300">発注点：{item.reorder_threshold}</div>
                      </div>
                      <button onClick={() => quickOut(item)}
                        disabled={item.stock_quantity <= 0}
                        className="text-xs bg-gray-100 text-gray-600 px-2 py-1.5 rounded-lg hover:bg-red-50 hover:text-red-600 disabled:opacity-30 transition-colors">
                        -1
                      </button>
                      <button onClick={() => setShowTransaction(item)}
                        className="text-xs bg-blue-50 text-blue-600 px-3 py-1.5 rounded-lg hover:bg-blue-100 transition-colors">
                        入出庫
                      </button>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </>
      )}

      {tab === 'log' && (
        <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
          <div className="px-5 py-3 border-b border-gray-100">
            <h3 className="text-sm font-semibold text-gray-700">入出庫ログ（直近50件）</h3>
          </div>
          {logs.length === 0 ? (
            <div className="p-6 text-center text-sm text-gray-400">ログがありません</div>
          ) : (
            <div className="divide-y divide-gray-50">
              {logs.map(log => (
                <div key={log.id} className="px-5 py-3 flex items-center gap-3">
                  <div className="text-xs text-gray-400 w-16">
                    {new Date(log.created_at).toLocaleDateString('ja-JP', { month: 'numeric', day: 'numeric' })}
                  </div>
                  <div className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                    log.type === 'in' ? 'bg-blue-50 text-blue-600' :
                    log.type === 'out' ? 'bg-red-50 text-red-600' :
                    log.type === 'transfer' ? 'bg-purple-50 text-purple-600' :
                    'bg-gray-100 text-gray-600'
                  }`}>
                    {log.type === 'in' ? '入庫' : log.type === 'out' ? '出庫' : log.type === 'transfer' ? '移動' : '調整'}
                  </div>
                  <div className="flex-1 text-sm text-gray-700">{log.inventory_items?.name}</div>
                  <div className="text-sm font-medium text-gray-800">
                    {log.type === 'out' ? '-' : '+'}{log.quantity}{log.inventory_items?.unit}
                  </div>
                  {log.note && <div className="text-xs text-gray-400">{log.note}</div>}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
