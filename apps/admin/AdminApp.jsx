import Admin from '../../src/components/Admin'
import ErrorBoundary from '../../src/components/ui/ErrorBoundary'
import Tag from '../../src/components/ui/Tag'

export default function AdminApp() {
  return (
    <ErrorBoundary>
      <div className="flex min-h-screen flex-col text-ink">
        <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-bg/90 backdrop-blur-md">
          <div className="container-app flex items-center justify-between gap-4 py-3">
            <div className="flex flex-col leading-tight">
              <span className="text-lg font-bold tracking-tight text-heading">
                AjakMain Admin
              </span>
              <span className="text-[13px] font-medium text-muted">
                Panel internal Inlife Surabaya
              </span>
            </div>

            <Tag tone="accent">Supabase Auth</Tag>
          </div>
        </header>

        <main className="container-app flex-1 py-8 md:py-12">
          <Admin />
        </main>

        <footer className="border-t border-white/[0.08] bg-bg/70 py-8 text-center text-[13px] text-muted">
          <div className="container-app">
            © {new Date().getFullYear()} AjakMain Admin — Inlife Surabaya
          </div>
        </footer>
      </div>
    </ErrorBoundary>
  )
}
