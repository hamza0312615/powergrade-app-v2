import React, { lazy, Suspense, useCallback, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import BottomNav from './components/BottomNav.jsx'
import Home from './screens/Home.jsx'
import Test from './screens/Test.jsx'
import Result from './screens/Result.jsx'
import Live from './screens/Live.jsx'
import History from './screens/History.jsx'
import Guide from './screens/Guide.jsx'
import { LanguageProvider, useLang } from './lib/i18n.jsx'

// Passport is lazy (Round 6 performance pass): it carries react-qr-code and
// html-to-image, which no other screen needs at first paint.
const Passport = lazy(() => import('./screens/Passport.jsx'))

// Result and Passport are flow screens, not tabs: Test/History hand them
// their data via handlers and the bottom nav keeps the owning tab lit.
const SCREENS = { home: Home, test: Test, result: Result, passport: Passport, live: Live, history: History, guide: Guide }

function LangToggle() {
  const { lang, setLang } = useLang()
  return (
    <div className="flex items-center justify-end px-5" style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 30px)' }}>
      <button
        onClick={() => setLang(lang === 'ur' ? 'en' : 'ur')}
        className="px-4 py-2 rounded-full btn-navy text-[13px] font-bold shadow-warmSm"
        aria-label={lang === 'ur' ? 'Switch language to English' : 'زبان اردو میں بدلیں'}
      >
        {lang === 'ur' ? 'English' : 'اردو'}
      </button>
    </div>
  )
}

function ScreenLoading() {
  const { t } = useLang()
  return (
    <div className="px-5 pt-6 pb-28">
      <section className="card p-5">
        <p className="text-[14px] text-ink">{t('Loading…')}</p>
      </section>
    </div>
  )
}

function AppInner() {
  const [screen, setScreen] = useState('home')
  const [resultData, setResultData] = useState(null)
  const [passportRecord, setPassportRecord] = useState(null)
  const [passportFrom, setPassportFrom] = useState('history')
  const [guardId, setGuardId] = useState(null)
  const Screen = SCREENS[screen]

  const openResult = useCallback((bundle) => {
    setResultData(bundle)
    setScreen('result')
  }, [])

  const openPassport = useCallback((record, from = 'history') => {
    setPassportRecord(record)
    setPassportFrom(from)
    setScreen('passport')
  }, [])

  // Passport's Swap Guard button: land on History with the guard open.
  const verifyPanel = useCallback((record) => {
    setGuardId(record.id)
    setScreen('history')
  }, [])

  const consumeGuard = useCallback(() => setGuardId(null), [])

  const navActive =
    screen === 'result' ? 'test'
    : screen === 'passport' ? (passportFrom === 'result' ? 'test' : passportFrom === 'home' ? 'home' : 'history')
    : screen

  return (
    <div className="min-h-dvh bg-ivory font-body">
      <div className="mx-auto w-full max-w-[430px] relative">
        <LangToggle />
        <AnimatePresence mode="wait">
          <motion.main
            key={screen}
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -24 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
          >
            <Suspense fallback={<ScreenLoading />}>
              <Screen
                onNavigate={setScreen}
                onTestComplete={openResult}
                onOpenResult={openResult}
                resultData={resultData}
                onOpenPassport={openPassport}
                passportRecord={passportRecord}
                passportFrom={passportFrom}
                onVerifyPanel={verifyPanel}
                guardId={guardId}
                onGuardConsumed={consumeGuard}
              />
            </Suspense>
          </motion.main>
        </AnimatePresence>
        <BottomNav active={navActive} onNavigate={setScreen} />
      </div>
    </div>
  )
}

export default function App() {
  return (
    <LanguageProvider>
      <AppInner />
    </LanguageProvider>
  )
}
