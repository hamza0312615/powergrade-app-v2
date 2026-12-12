import React from 'react'
import { useLang } from '../lib/i18n.jsx'

const Icon = ({ d }) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
)

export const TABS = [
  { id: 'home', label: 'Home', d: 'M3 10.5 12 3l9 7.5M5 9.5V21h14V9.5' },
  { id: 'test', label: 'Test', d: 'M13 2 4.5 13.5H11L9.5 22 19 10h-6.5L13 2z' },
  { id: 'live', label: 'Live', d: 'M3 12h4l2.5-7 4 14 2.5-7H21' },
  { id: 'history', label: 'History', d: 'M3.5 12a8.5 8.5 0 1 1 2.5 6M3.5 12H7m-3.5 0V8.5M12 7.5V12l3 2' },
  { id: 'guide', label: 'Guide', d: 'M4 19.5V5a2 2 0 0 1 2-2h13v16H6.5a2.5 2.5 0 0 0 0 5H19' },
]

export default function BottomNav({ active, onNavigate }) {
  const { t: tr } = useLang()
  return (
    <nav className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] bg-card/95 backdrop-blur border-t border-[#F0E2C4] px-2 pt-2 pb-[max(env(safe-area-inset-bottom),0.5rem)] z-40">
      <div className="flex justify-between">
        {TABS.map((t) => {
          const isActive = active === t.id
          return (
            <button
              key={t.id}
              onClick={() => onNavigate(t.id)}
              className={`flex flex-col items-center gap-0.5 px-3.5 py-2.5 rounded-full text-[11px] font-semibold transition-colors ${
                isActive ? 'bg-cream text-amber-text' : 'text-warmgrey'
              }`}
              aria-current={isActive ? 'page' : undefined}
            >
              <Icon d={t.d} />
              {tr(t.label)}
            </button>
          )
        })}
      </div>
    </nav>
  )
}
