'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'

type StorageFile = {
  id: string
  name: string
  category: string | null
  file_url: string
  file_size: number | null
  created_at: string
}

const CATEGORIES = ['就業規則', 'マニュアル', '契約書', '議事録', '申請書類', 'その他']

export default function StoragePage() {
  const [files, setFiles] = useState<StorageFile[]>([])
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [clinicId, setClinicId] = useState<string | null>(null)
  const [userId, setUserId] = useState<string | null>(null)
  const [filterCategory, setFilterCategory] = useState<string>('all')
  const [category, setCategory] = useState('就業規則')
  const supabase = createClient()

  useEffect(() => { loadData() }, [])

  async function loadData() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    setUserId(user.id)
    const { data: u } = await supabase.from('users').select('clinic_id').eq('id', user.id).single()
    if (u) setClinicId(u.clinic_id)

    const { data } = await supabase
      .from('storage_files').select('*').order('created_at', { ascending: false })
    if (data) setFiles(data)
    setLoading(false)
  }

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file || !clinicId || !userId) return
    setUploading(true)

    const ext = file.name.split('.').pop()
    const path = `${clinicId}/${Date.now()}.${ext}`

    const { error: uploadError } = await supabase.storage
      .from('clinic-files')
      .upload(path, file)

    if (uploadError) {
      alert('アップロードに失敗しました: ' + uploadError.message)
      setUploading(false)
      return
    }

    const { data: { publicUrl } } = supabase.storage
      .from('clinic-files')
      .getPublicUrl(path)

    await supabase.from('storage_files').insert({
      clinic_id: clinicId,
      uploaded_by: userId,
      name: file.name,
      category,
      file_url: publicUrl,
      file_size: file.size,
    })

    e.target.value = ''
    setUploading(false)
    await loadData()
  }

  async function handleDelete(file: StorageFile) {
    if (!confirm(`「${file.name}」を削除しますか？`)) return
    const path = new URL(file.file_url).pathname.split('/clinic-files/')[1]
    await supabase.storage.from('clinic-files').remove([path])
    await supabase.from('storage_files').delete().eq('id', file.id)
    await loadData()
  }

  function formatSize(bytes: number | null) {
    if (!bytes) return ''
    if (bytes < 1024) return `${bytes}B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)}KB`
    return `${(bytes / 1024 / 1024).toFixed(1)}MB`
  }

  function getFileIcon(name: string) {
    const ext = name.split('.').pop()?.toLowerCase()
    if (['pdf'].includes(ext || '')) return '📄'
    if (['doc', 'docx'].includes(ext || '')) return '📝'
    if (['xls', 'xlsx', 'csv'].includes(ext || '')) return '📊'
    if (['ppt', 'pptx'].includes(ext || '')) return '📑'
    if (['jpg', 'jpeg', 'png', 'gif'].includes(ext || '')) return '🖼️'
    return '📁'
  }

  const displayFiles = filterCategory === 'all'
    ? files
    : files.filter(f => f.category === filterCategory)

  return (
    <div className="p-6 max-w-3xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-bold text-gray-900">収納庫</h2>
        <div className="text-xs text-gray-400">{files.length}件</div>
      </div>

      {/* アップロードエリア */}
      <div className="bg-white rounded-2xl border border-gray-200 p-5 mb-6">
        <h3 className="text-sm font-semibold text-gray-700 mb-3">ファイルをアップロード</h3>
        <div className="flex gap-3 mb-3">
          <select value={category} onChange={e => setCategory(e.target.value)}
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
            {CATEGORIES.map(c => <option key={c}>{c}</option>)}
          </select>
          <label className={`flex-1 flex items-center justify-center gap-2 border-2 border-dashed rounded-lg px-4 py-3 cursor-pointer transition-colors ${uploading ? 'border-blue-300 bg-blue-50' : 'border-gray-200 hover:border-blue-300 hover:bg-blue-50'}`}>
            <span className="text-sm text-gray-500">
              {uploading ? 'アップロード中...' : 'クリックしてファイルを選択'}
            </span>
            <input type="file" className="hidden" onChange={handleUpload} disabled={uploading}
              accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.png,.jpg,.jpeg,.csv,.txt" />
          </label>
        </div>
        <p className="text-xs text-gray-400">対応形式：PDF, Word, Excel, PowerPoint, 画像（PNG/JPG）, CSV, テキスト</p>
      </div>

      {/* カテゴリフィルター */}
      <div className="flex gap-2 mb-4 flex-wrap">
        <button onClick={() => setFilterCategory('all')}
          className={`text-xs px-3 py-1.5 rounded-full font-medium transition-colors ${filterCategory === 'all' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
          すべて
        </button>
        {CATEGORIES.map(c => (
          <button key={c} onClick={() => setFilterCategory(c)}
            className={`text-xs px-3 py-1.5 rounded-full font-medium transition-colors ${filterCategory === c ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
            {c}
          </button>
        ))}
      </div>

      {/* ファイル一覧 */}
      <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
        {loading ? (
          <div className="p-6 text-center text-sm text-gray-400">読み込み中...</div>
        ) : displayFiles.length === 0 ? (
          <div className="p-8 text-center">
            <div className="text-3xl mb-2">🗂️</div>
            <div className="text-sm text-gray-400">ファイルがありません</div>
          </div>
        ) : (
          <div className="divide-y divide-gray-50">
            {displayFiles.map(file => (
              <div key={file.id} className="px-5 py-3 flex items-center gap-3">
                <span className="text-xl">{getFileIcon(file.name)}</span>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium text-gray-800 truncate">{file.name}</div>
                  <div className="text-xs text-gray-400 mt-0.5 flex items-center gap-2">
                    {file.category && <span className="bg-gray-100 px-1.5 py-0.5 rounded">{file.category}</span>}
                    {file.file_size && <span>{formatSize(file.file_size)}</span>}
                    <span>{new Date(file.created_at).toLocaleDateString('ja-JP')}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <a href={file.file_url} target="_blank" rel="noopener noreferrer"
                    className="text-xs text-blue-600 hover:underline px-2 py-1">
                    開く
                  </a>
                  <button onClick={() => handleDelete(file)}
                    className="text-gray-300 hover:text-red-400 text-xs transition-colors">✕</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
