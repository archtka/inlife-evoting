import { useState } from 'react'
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom'
import Home from './components/Home'
import UseVote from './components/UseVote'
import Button from './components/ui/Button'
import ErrorBoundary from './components/ui/ErrorBoundary'

function AppShell() {
  const [isUseVoteOpen, setIsUseVoteOpen] = useState(false)
  const [refreshTrigger, setRefreshTrigger] = useState(0)
  const [activeNav, setActiveNav] = useState('home') // 'home' | 'voting' | 'products'
  const [navSignal, setNavSignal] = useState({ target: 'home', nonce: 0 })

  function triggerDataRefresh() {
    setRefreshTrigger((prev) => prev + 1)
  }

  function handleNavigate(target) {
    setActiveNav(target)
    setNavSignal((prev) => ({ target, nonce: prev.nonce + 1 }))
  }

  function handleOpenProductsFromUseVote() {
    setIsUseVoteOpen(false)
    handleNavigate('products')
  }

  const navItems = [
    { key: 'home', label: 'Beranda' },
    { key: 'voting', label: 'Event Voting' },
    { key: 'products', label: 'Produk Telkomsel', tone: 'tsel' },
  ]

  return (
    <div className="flex min-h-screen flex-col text-ink">
      {/* Navbar kaca tipis dengan logo dan menu navigasi */}
      <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-bg/90 backdrop-blur-md">
        <div className="container-app flex items-center justify-between gap-4 py-3">
          <Link
            to="/"
            onClick={() => handleNavigate('home')}
            className="group flex flex-col text-left leading-tight"
          >
            <span className="text-lg font-bold tracking-tight text-heading transition-colors duration-150 group-hover:text-accent">
              AjakMain
            </span>
            <span className="text-[13px] font-medium text-muted">
              by Inlife Surabaya
            </span>
          </Link>

          {/* Menu navigasi tengah (desktop & tablet) */}
          <nav
            aria-label="Navigasi utama"
            className="hidden items-center gap-1 rounded-full border border-white/[0.08] bg-white/[0.03] p-1 md:flex"
          >
            {navItems.map((item) => {
              const isActive = activeNav === item.key
              const activeClass =
                item.tone === 'tsel'
                  ? 'bg-tsel/[0.16] text-tsel-soft border border-tsel/35'
                  : 'bg-accent/[0.12] text-heading border border-accent/40'
              const idleClass =
                'border border-transparent text-muted hover:bg-white/[0.05] hover:text-ink'

              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => handleNavigate(item.key)}
                  className={`min-h-[40px] cursor-pointer rounded-full px-4 py-1.5 text-sm font-semibold transition-colors duration-150 ${
                    isActive ? activeClass : idleClass
                  }`}
                >
                  {item.label}
                </button>
              )
            })}
          </nav>

          <Button
            variant="primary"
            size="sm"
            withArrow
            onClick={() => setIsUseVoteOpen(true)}
          >
            Mulai vote
          </Button>
        </div>

        {/* Bar navigasi ringkas untuk ponsel */}
        <nav
          aria-label="Navigasi utama ponsel"
          className="border-t border-white/[0.06] md:hidden"
        >
          <div className="container-app flex items-center gap-1.5 overflow-x-auto py-2">
            {navItems.map((item) => {
              const isActive = activeNav === item.key
              const activeClass =
                item.tone === 'tsel'
                  ? 'border-tsel/35 bg-tsel/[0.16] text-tsel-soft'
                  : 'border-accent/40 bg-accent/[0.12] text-heading'

              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => handleNavigate(item.key)}
                  className={`min-h-[38px] shrink-0 cursor-pointer rounded-full border px-3.5 py-1.5 text-[13px] font-semibold transition-colors duration-150 ${
                    isActive
                      ? activeClass
                      : 'border-white/[0.08] bg-white/[0.03] text-muted hover:text-ink'
                  }`}
                >
                  {item.label}
                </button>
              )
            })}
          </div>
        </nav>
      </header>

      {/* Konten utama dengan ruang kiri-kanan lega */}
      <main className="container-app flex-1 py-8 md:py-12">
        <Routes>
          <Route
            path="/"
            element={
              <Home
                refreshTrigger={refreshTrigger}
                navSignal={navSignal}
                onSectionChange={(tab) =>
                  setActiveNav(tab === 'products' ? 'products' : 'voting')
                }
                onDataChanged={triggerDataRefresh}
              />
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>

      {/* Footer */}
      <footer className="border-t border-white/[0.08] bg-bg/70 py-8 text-center text-[13px] text-muted">
        <div className="container-app">
          © {new Date().getFullYear()} AjakMain E-Voting by Inlife Surabaya.
        </div>
      </footer>

      {/* Modal Vote berbasis Event -> Kandidat */}
      {isUseVoteOpen && (
        <UseVote
          onClose={() => setIsUseVoteOpen(false)}
          onSuccess={triggerDataRefresh}
          onGoToProducts={handleOpenProductsFromUseVote}
        />
      )}
    </div>
  )
}

function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <AppShell />
      </BrowserRouter>
    </ErrorBoundary>
  )
}

export default App
