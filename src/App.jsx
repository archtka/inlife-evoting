import { useState } from 'react'
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom'
import Home from './components/Home'
import UseVote from './components/UseVote'
import Button from './components/ui/Button'

function AppShell() {
  const [isUseVoteOpen, setIsUseVoteOpen] = useState(false)
  const [refreshTrigger, setRefreshTrigger] = useState(0)
  const [productsTabSignal, setProductsTabSignal] = useState(0)

  function triggerDataRefresh() {
    setRefreshTrigger((prev) => prev + 1)
  }

  function handleOpenProductsFromUseVote() {
    setIsUseVoteOpen(false)
    setProductsTabSignal((prev) => prev + 1)
  }

  return (
    <div className="flex min-h-screen flex-col text-ink">
      {/* Navbar kaca tipis yang tetap terlihat saat digulir */}
      <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-bg/85 backdrop-blur-md">
        <div className="container-app flex items-center justify-between gap-4 py-3.5">
          <Link to="/" className="group flex flex-col text-left">
            <span className="text-lg font-bold tracking-tight text-heading transition-colors duration-150 group-hover:text-accent">
              AjakMain
            </span>
            <span className="text-[13px] font-medium text-muted">
              by Inlife Surabaya
            </span>
          </Link>

          {/* ASUMSI: Tombol "Mulai vote" dipertahankan sebagai satu-satunya tombol navbar */}
          <Button
            variant="primary"
            size="sm"
            withArrow
            onClick={() => setIsUseVoteOpen(true)}
          >
            Mulai vote
          </Button>
        </div>
      </header>

      {/* Konten utama dengan ruang kiri-kanan lega */}
      <main className="container-app flex-1 py-8 md:py-12">
        <Routes>
          <Route
            path="/"
            element={
              <Home
                refreshTrigger={refreshTrigger}
                productsTabSignal={productsTabSignal}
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
    <BrowserRouter>
      <AppShell />
    </BrowserRouter>
  )
}

export default App
