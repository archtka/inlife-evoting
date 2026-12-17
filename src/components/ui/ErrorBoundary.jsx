import { Component } from 'react'
import Button from './Button'

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, message: '' }
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      message: error?.message || 'Terjadi kesalahan tak terduga pada aplikasi.',
    }
  }

  componentDidCatch(error, info) {
    console.error('Uncaught application error:', error, info)
  }

  handleReload = () => {
    window.location.reload()
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-bg px-6 py-12 text-ink">
          <div className="glass-panel max-w-md rounded-3xl p-8 text-center">
            <h1 className="text-2xl font-bold text-heading">
              Ups, terjadi gangguan
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-muted">
              {this.state.message}
            </p>
            <div className="mt-6 flex justify-center">
              <Button variant="primary" onClick={this.handleReload}>
                Muat ulang halaman
              </Button>
            </div>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}
