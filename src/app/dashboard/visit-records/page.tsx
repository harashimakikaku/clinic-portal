'use client'

import { useEffect } from 'react'

const SHEET_URL = 'https://docs.google.com/spreadsheets/d/1Tkz66Hrbg29yd8gNjJMceF0EhXMghyY2ntI0FgfG1Mg/edit?gid=0#gid=0'

export default function VisitRecordsPage() {
  useEffect(() => {
    window.open(SHEET_URL, '_blank')
  }, [])

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center gap-4">
      <p className="text-gray-500 text-sm">Googleスプレッドシートを開いています...</p>
      <a
        href={SHEET_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="text-blue-600 text-sm hover:underline"
      >
        開かない場合はこちらをタップ
      </a>
      <a href="/dashboard" className="text-gray-400 text-xs hover:underline mt-4">
        ← ダッシュボードに戻る
      </a>
    </div>
  )
}
