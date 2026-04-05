import { createClient } from '@/lib/supabase/server'

const modules = [
  {
    href: '/dashboard/inventory',
    label: '在庫管理システム',
    desc: '商品の在庫数・入出庫の管理',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-7 h-7">
        <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/>
        <polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/>
      </svg>
    ),
    iconBg: 'bg-green-100',
    iconColor: 'text-green-600',
  },
  {
    href: '/dashboard/petty-cash',
    label: '小口現金システム',
    desc: '小口現金の出納・精算管理',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-7 h-7">
        <line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>
      </svg>
    ),
    iconBg: 'bg-blue-100',
    iconColor: 'text-blue-600',
  },
  {
    href: '/dashboard/attendance',
    label: '勤怠管理システム',
    desc: '出退勤の記録・勤怠状況管理',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-7 h-7">
        <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
      </svg>
    ),
    iconBg: 'bg-red-100',
    iconColor: 'text-red-500',
  },
  {
    href: '/dashboard/visit-records',
    label: '往診記録',
    desc: '往診記録のスプレッドシート',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-7 h-7">
        <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>
      </svg>
    ),
    iconBg: 'bg-orange-100',
    iconColor: 'text-orange-500',
  },
  {
    href: '/dashboard/sales',
    label: '自費管理システム',
    desc: '自費データの入力・編集・振込確認',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-7 h-7">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>
        <line x1="12" y1="18" x2="12" y2="12"/><line x1="9" y1="15" x2="15" y2="15"/>
      </svg>
    ),
    iconBg: 'bg-purple-100',
    iconColor: 'text-purple-600',
  },
  {
    href: '/dashboard/reservation',
    label: '自由診療予約管理',
    desc: '自由診療の予約受付・スケジュール管理',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-7 h-7">
        <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/>
        <line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>
      </svg>
    ),
    iconBg: 'bg-teal-100',
    iconColor: 'text-teal-600',
  },
  {
    href: '/dashboard/consult',
    label: '医療コンサルト依頼',
    desc: '医療コンサルトの依頼・管理',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-7 h-7">
        <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>
      </svg>
    ),
    iconBg: 'bg-indigo-100',
    iconColor: 'text-indigo-600',
  },
]

export default async function DashboardPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const now = new Date()
  const dateStr = now.toLocaleDateString('ja-JP', { month: 'numeric', day: 'numeric', weekday: 'short' })
  const timeStr = now.toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' })

  return (
    <div className="min-h-screen bg-gray-50">
      {/* ヘッダー */}
      <div className="bg-white border-b border-gray-200 px-6 py-5 text-center">
        <h1 className="text-2xl font-bold text-gray-900">Dr.force 業務ポータル</h1>
        <p className="text-sm text-gray-400 mt-1">各システムにアクセスできます</p>
        <p className="text-sm text-blue-500 mt-0.5">{dateStr} {timeStr}</p>
      </div>

      {/* モジュールグリッド */}
      <div className="p-6 max-w-5xl mx-auto">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {modules.map((mod) => (
            <a
              key={mod.href}
              href={mod.href}
              className="bg-white rounded-2xl border border-gray-200 p-6 hover:shadow-md hover:border-gray-300 transition-all group"
            >
              <div className={`w-14 h-14 rounded-2xl ${mod.iconBg} ${mod.iconColor} flex items-center justify-center mb-4`}>
                {mod.icon}
              </div>
              <div className="font-bold text-gray-900 text-base mb-1">{mod.label}</div>
              <div className="text-sm text-gray-400 mb-4">{mod.desc}</div>
              <div className="text-sm text-blue-500 group-hover:text-blue-600 font-medium">
                開く →
              </div>
            </a>
          ))}
        </div>
      </div>
    </div>
  )
}
