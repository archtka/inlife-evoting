import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertCircle, ArrowLeft, ArrowRight, CheckCircle2 } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { castVoteWithCode, checkVoteCodeQuota } from '../lib/ballot'
import Avatar from './Avatar'
import BuyVotesFlow from './BuyVotesFlow'
import Button from './ui/Button'
import Field, { INPUT_BASE_CLASS } from './ui/Field'
import Modal from './ui/Modal'

function isEventCurrentlyRunning(ev) {
  if (ev.status !== 'active') return false
  const now = Date.now()
  if (ev.start_at) {
    const startMs = new Date(ev.start_at).getTime()
    if (!Number.isNaN(startMs) && now < startMs) return false
  }
  if (ev.end_at) {
    const endMs = new Date(ev.end_at).getTime()
    if (!Number.isNaN(endMs) && now > endMs) return false
  }
  return true
}

export default function UseVote({
  initialCode = '',
  onClose,
  onSuccess,
  onGoToProducts,
}) {
  const [mode, setMode] = useState('vote') // 'vote' | 'buy'
  const [buyingBusy, setBuyingBusy] = useState(false)

  const [events, setEvents] = useState([])
  const [entries, setEntries] = useState([])
  const [loadingData, setLoadingData] = useState(true)
  const [loadError, setLoadError] = useState('')

  const [voteCode, setVoteCode] = useState(initialCode.toUpperCase())
  const [selectedEventId, setSelectedEventId] = useState('')
  const [selectedEntryId, setSelectedEntryId] = useState('')
  const [voteAmount, setVoteAmount] = useState('1')

  // ASUMSI: Kuota kode suara dicek otomatis dengan jeda singkat; tombol "Cek kuota" dihapus
  const [checkingCode, setCheckingCode] = useState(false)
  const [checkedQuota, setCheckedQuota] = useState(null)
  const [codeCheckError, setCodeCheckError] = useState('')

  const [submitting, setSubmitting] = useState(false)
  const [fieldErrors, setFieldErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [successInfo, setSuccessInfo] = useState(null)

  const queryRunningEventData = useCallback(async () => {
    const [eventsRes, entriesRes] = await Promise.all([
      supabase
        .from('events')
        .select('*')
        .eq('status', 'active')
        .order('created_at', { ascending: true }),
      supabase
        .from('event_entries')
        .select(
          'id, event_id, participant_id, vote_count, participant:participants(id, name, image_url)',
        )
        .order('vote_count', { ascending: false }),
    ])

    if (eventsRes.error) throw eventsRes.error
    if (entriesRes.error) throw entriesRes.error

    return {
      runningEvents: (eventsRes.data ?? []).filter(isEventCurrentlyRunning),
      entryList: entriesRes.data ?? [],
    }
  }, [])

  const applyRunningEventData = useCallback(({ runningEvents, entryList }) => {
    setEvents(runningEvents)
    setEntries(entryList)

    if (runningEvents.length > 0) {
      const firstEventId = runningEvents[0].id
      setSelectedEventId((prev) => prev || firstEventId)
      const firstEventEntries = entryList.filter(
        (e) => e.event_id === firstEventId,
      )
      if (firstEventEntries.length > 0) {
        setSelectedEntryId((prev) => prev || firstEventEntries[0].id)
      }
    }
  }, [])

  useEffect(() => {
    let active = true

    queryRunningEventData()
      .then((data) => {
        if (!active) return
        applyRunningEventData(data)
        setLoadError('')
      })
      .catch((err) => {
        if (!active) return
        console.error(
          '[AjakMain] Gagal memuat event berjalan di Mulai vote:',
          err,
        )
        setLoadError('Data event belum bisa dimuat. Coba lagi sebentar lagi.')
      })
      .finally(() => {
        if (active) setLoadingData(false)
      })

    return () => {
      active = false
    }
  }, [queryRunningEventData, applyRunningEventData])

  async function handleRetryRunningEvents() {
    setLoadingData(true)
    setLoadError('')
    try {
      const data = await queryRunningEventData()
      applyRunningEventData(data)
    } catch (err) {
      console.error(
        '[AjakMain] Gagal memuat ulang event berjalan di Mulai vote:',
        err,
      )
      setLoadError('Data event belum bisa dimuat. Coba lagi sebentar lagi.')
    } finally {
      setLoadingData(false)
    }
  }

  // Auto-check kuota ketika panjang kode cukup (mis. INLIFE-XXXXX)
  useEffect(() => {
    const normalized = voteCode.trim().toUpperCase()
    if (mode !== 'vote' || normalized.length < 6 || successInfo) {
      return undefined
    }

    let cancelled = false
    const timer = setTimeout(() => {
      setCheckingCode(true)
      setCodeCheckError('')
      checkVoteCodeQuota(normalized)
        .then((data) => {
          if (cancelled) return
          setCheckedQuota(data)
          setCodeCheckError('')
        })
        .catch((err) => {
          if (cancelled) return
          setCheckedQuota(null)
          setCodeCheckError(
            err.message ||
              'Kode suara tidak ditemukan. Periksa kembali penulisan kode Anda.',
          )
        })
        .finally(() => {
          if (!cancelled) setCheckingCode(false)
        })
    }, 450)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [voteCode, mode, successInfo])

  const selectedEvent = useMemo(
    () => events.find((ev) => ev.id === selectedEventId) || null,
    [events, selectedEventId],
  )

  const eventEntries = useMemo(() => {
    if (!selectedEventId) return []
    return entries.filter((entry) => entry.event_id === selectedEventId)
  }, [entries, selectedEventId])

  const effectiveEntryId = useMemo(() => {
    if (eventEntries.some((e) => e.id === selectedEntryId)) {
      return selectedEntryId
    }
    return eventEntries[0]?.id || ''
  }, [eventEntries, selectedEntryId])

  const selectedEntry = useMemo(
    () => eventEntries.find((e) => e.id === effectiveEntryId) || null,
    [eventEntries, effectiveEntryId],
  )

  function handleChangeEvent(newEventId) {
    setSelectedEventId(newEventId)
    const firstMatch = entries.find((e) => e.event_id === newEventId)
    setSelectedEntryId(firstMatch?.id || '')
    setFormError('')
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setFormError('')
    const nextErrors = {}

    const normalizedCode = voteCode.trim().toUpperCase()
    const amount = Number.parseInt(voteAmount, 10)

    if (!normalizedCode) {
      nextErrors.code = 'Kode suara wajib diisi.'
    }
    if (!selectedEvent) {
      nextErrors.event = 'Pilih event yang sedang berjalan.'
    }
    if (!selectedEntry) {
      nextErrors.candidate = 'Pilih kandidat yang ingin didukung.'
    }
    if (!Number.isInteger(amount) || amount <= 0) {
      nextErrors.amount = 'Masukkan jumlah suara berupa angka minimal 1.'
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors)
      return
    }

    setFieldErrors({})
    setSubmitting(true)

    try {
      const res = await castVoteWithCode({
        code: normalizedCode,
        entryId: selectedEntry.id,
        amount,
      })

      const newVoteCount =
        res.newVoteCount ?? (Number(selectedEntry.vote_count) || 0) + amount

      setEntries((prev) =>
        prev.map((item) =>
          item.id === selectedEntry.id
            ? { ...item, vote_count: newVoteCount }
            : item,
        ),
      )

      if (checkedQuota) {
        setCheckedQuota({ ...checkedQuota, remaining_votes: res.remaining })
      }

      setSuccessInfo({
        code: normalizedCode,
        eventTitle: selectedEvent.title,
        candidateName: selectedEntry.participant?.name || 'Kandidat',
        votesUsed: amount,
        newVoteCount,
        remainingVotes: res.remaining,
      })

      onSuccess?.()
    } catch (err) {
      setFormError(
        err.message ||
          'Gagal mengirim suara. Periksa kode suara dan sisa kuota Anda lalu coba lagi.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  function handleVoteAgain() {
    setSuccessInfo(null)
    setVoteAmount('1')
    setFormError('')
    setFieldErrors({})
  }

  function handleApplyBoughtCode(receipt) {
    if (!receipt?.code) return
    setVoteCode(receipt.code)
    setCheckedQuota({
      code: receipt.code,
      buyer_name: receipt.buyerName,
      remaining_votes: receipt.votes,
    })
    setCodeCheckError('')
    setVoteAmount('1')
    setFormError('')
    setFieldErrors({})
    setMode('vote')
  }

  const formId = 'use-vote-form'

  let footerNode = null
  if (successInfo) {
    footerNode =
      successInfo.remainingVotes > 0 ? (
        <Button
          variant="primary"
          withArrow
          className="w-full"
          onClick={handleVoteAgain}
        >
          Vote lagi ({successInfo.remainingVotes} suara tersisa)
        </Button>
      ) : (
        <Button variant="primary" className="w-full" onClick={onClose}>
          Selesai
        </Button>
      )
  } else if (mode === 'vote') {
    footerNode = (
      <Button
        type="submit"
        form={formId}
        variant="primary"
        withArrow
        disabled={submitting || !selectedEntry || events.length === 0}
        className="w-full"
      >
        {submitting ? 'Mengirim suara...' : 'Kirim suara'}
      </Button>
    )
  }

  const modalTitle = successInfo
    ? 'Suara berhasil dikirim'
    : mode === 'buy'
      ? 'Beli paket suara'
      : 'Mulai vote'

  const modalSubtitle = successInfo
    ? 'Terima kasih sudah mendukung kandidat pilihanmu'
    : mode === 'buy'
      ? 'Pilih paket suara lalu dapatkan kode yang langsung terisi otomatis'
      : 'Masukkan kode suara, pilih event, lalu pilih kandidat tujuan'

  return (
    <Modal
      title={modalTitle}
      subtitle={modalSubtitle}
      onClose={onClose}
      disableClose={submitting || buyingBusy}
      footer={footerNode}
    >
      {successInfo ? (
        <div className="space-y-7">
          <div className="rounded-2xl border border-accent/30 bg-accent/[0.10] p-6 text-center">
            <CheckCircle2
              aria-hidden="true"
              className="mx-auto h-10 w-10 text-accent"
            />
            <h3 className="mt-3 text-xl font-bold text-heading">
              Terima kasih, suaramu untuk {successInfo.candidateName} berhasil
              masuk.
            </h3>
            <p className="mt-2 text-sm text-muted">
              Sebanyak {successInfo.votesUsed} suara ditambahkan pada event{' '}
              <strong className="text-heading">{successInfo.eventTitle}</strong>.
            </p>
          </div>

          <div className="space-y-3 rounded-2xl border border-white/[0.08] bg-bg/70 p-5 text-sm">
            <div className="flex justify-between gap-4">
              <span className="text-muted">Event</span>
              <span className="font-semibold text-heading">
                {successInfo.eventTitle}
              </span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-muted">Kandidat</span>
              <span className="font-semibold text-heading">
                {successInfo.candidateName}
              </span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-muted">Total suara saat ini</span>
              <span className="font-bold text-accent">
                {Number(successInfo.newVoteCount).toLocaleString('id-ID')} suara
              </span>
            </div>
            <div className="flex justify-between gap-4 border-t border-white/[0.08] pt-3">
              <span className="text-muted">Sisa kuota ({successInfo.code})</span>
              <span className="font-bold text-heading">
                {successInfo.remainingVotes} suara
              </span>
            </div>
          </div>
        </div>
      ) : mode === 'buy' ? (
        <div className="space-y-6">
          <button
            type="button"
            disabled={buyingBusy}
            onClick={() => setMode('vote')}
            className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 text-sm font-semibold text-accent underline-offset-4 hover:underline disabled:opacity-50"
          >
            <ArrowLeft aria-hidden="true" className="h-4 w-4" />
            <span>Kembali ke masukkan kode suara</span>
          </button>

          <BuyVotesFlow
            onApplyCode={handleApplyBoughtCode}
            onDataUpdated={onSuccess}
            onBusyChange={setBuyingBusy}
          />

          {onGoToProducts && (
            <div className="border-t border-white/[0.08] pt-4 text-center">
              <button
                type="button"
                disabled={buyingBusy}
                onClick={onGoToProducts}
                className="group inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 px-2 text-[13px] font-medium text-muted underline-offset-4 transition-colors duration-150 hover:text-ink hover:underline disabled:opacity-50"
              >
                <span>Mau bonus suara? Lihat produk Telkomsel</span>
                <ArrowRight
                  aria-hidden="true"
                  className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
                />
              </button>
            </div>
          )}
        </div>
      ) : (
        <form
          id={formId}
          onSubmit={handleSubmit}
          noValidate
          className="space-y-6"
        >
          {/* 1. Kode suara (cek kuota otomatis) + tautan Beli suara */}
          <div className="space-y-2.5">
            <Field
              label="Kode suara"
              required
              error={fieldErrors.code || codeCheckError}
            >
              {(id) => (
                <div className="space-y-2">
                  <input
                    id={id}
                    type="text"
                    required
                    aria-required="true"
                    autoComplete="off"
                    value={voteCode}
                    onChange={(e) => {
                      const nextVal = e.target.value.toUpperCase()
                      setVoteCode(nextVal)
                      setCheckedQuota(null)
                      setCodeCheckError('')
                      if (fieldErrors.code)
                        setFieldErrors((p) => ({ ...p, code: '' }))
                    }}
                    className={`${INPUT_BASE_CLASS} font-mono uppercase tracking-wider`}
                  />
                  {checkingCode && (
                    <p className="flex items-center gap-2 text-[13px] text-muted">
                      <span className="spinner" aria-hidden="true" />
                      <span>Memeriksa sisa kuota...</span>
                    </p>
                  )}
                  {!checkingCode && checkedQuota && !codeCheckError && (
                    <p className="flex items-center gap-1.5 text-[13px] font-medium text-accent">
                      <CheckCircle2
                        aria-hidden="true"
                        className="h-4 w-4 shrink-0"
                      />
                      <span>
                        Kode valid milik {checkedQuota.buyer_name || 'Pembeli'}{' '}
                        — sisa {checkedQuota.remaining_votes} suara
                      </span>
                    </p>
                  )}
                </div>
              )}
            </Field>

            <button
              type="button"
              onClick={() => {
                setFormError('')
                setFieldErrors({})
                setMode('buy')
              }}
              className="inline-flex min-h-[40px] cursor-pointer items-center gap-1 text-sm font-medium text-accent underline-offset-4 hover:underline"
            >
              <span>Belum punya kode suara? Beli suara</span>
            </button>
          </div>

          {loadingData ? (
            <div className="space-y-3">
              <div className="skeleton h-12 rounded-xl" />
              <div className="skeleton h-12 rounded-xl" />
              <div className="skeleton h-16 rounded-2xl" />
            </div>
          ) : loadError ? (
            <div
              role="alert"
              className="error-box space-y-3 rounded-2xl p-4 text-sm"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle
                  aria-hidden="true"
                  className="mt-0.5 h-4 w-4 shrink-0"
                />
                <span>{loadError}</span>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={handleRetryRunningEvents}
              >
                Coba lagi
              </Button>
            </div>
          ) : events.length === 0 ? (
            <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-5 text-sm text-muted">
              Saat ini belum ada event voting yang sedang berjalan.
            </div>
          ) : (
            <div className="space-y-5">
              {/* 2. Pilih event */}
              <Field label="Event" required error={fieldErrors.event}>
                {(id) => (
                  <select
                    id={id}
                    required
                    aria-required="true"
                    value={selectedEventId}
                    onChange={(e) => handleChangeEvent(e.target.value)}
                    className={INPUT_BASE_CLASS}
                  >
                    {events.map((ev) => (
                      <option key={ev.id} value={ev.id}>
                        {ev.title}
                      </option>
                    ))}
                  </select>
                )}
              </Field>

              {/* 3. Pilih kandidat */}
              <Field label="Kandidat" required error={fieldErrors.candidate}>
                {(id) =>
                  eventEntries.length === 0 ? (
                    <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-3 text-sm text-muted">
                      Belum ada kandidat yang ditempatkan di event ini.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <select
                        id={id}
                        required
                        aria-required="true"
                        value={effectiveEntryId}
                        onChange={(e) => setSelectedEntryId(e.target.value)}
                        className={INPUT_BASE_CLASS}
                      >
                        {eventEntries.map((entry) => (
                          <option key={entry.id} value={entry.id}>
                            {entry.participant?.name || 'Kandidat'} (
                            {(Number(entry.vote_count) || 0).toLocaleString(
                              'id-ID',
                            )}{' '}
                            suara)
                          </option>
                        ))}
                      </select>

                      {selectedEntry && (
                        <div className="flex items-center gap-3.5 rounded-2xl border border-white/[0.08] bg-bg/70 p-3.5">
                          <Avatar
                            src={selectedEntry.participant?.image_url}
                            name={selectedEntry.participant?.name || 'Kandidat'}
                            variant="circle"
                            className="h-12 w-12 shrink-0"
                            textClassName="text-sm"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-base font-bold text-heading">
                              {selectedEntry.participant?.name || 'Kandidat'}
                            </p>
                            <p className="text-[13px] text-muted">
                              {selectedEvent?.title}
                            </p>
                          </div>
                          <span className="shrink-0 text-sm font-bold text-accent">
                            {(
                              Number(selectedEntry.vote_count) || 0
                            ).toLocaleString('id-ID')}{' '}
                            suara
                          </span>
                        </div>
                      )}
                    </div>
                  )
                }
              </Field>

              {/* 4. Jumlah suara */}
              <Field
                label="Jumlah suara"
                required
                error={fieldErrors.amount}
                rightSlot={
                  checkedQuota && checkedQuota.remaining_votes > 0 ? (
                    <button
                      type="button"
                      onClick={() =>
                        setVoteAmount(String(checkedQuota.remaining_votes))
                      }
                      className="text-[13px] font-semibold text-accent underline-offset-4 hover:underline"
                    >
                      Pakai semua ({checkedQuota.remaining_votes})
                    </button>
                  ) : null
                }
              >
                {(id) => (
                  <input
                    id={id}
                    type="number"
                    min={1}
                    required
                    aria-required="true"
                    autoComplete="off"
                    value={voteAmount}
                    onChange={(e) => {
                      setVoteAmount(e.target.value)
                      if (fieldErrors.amount)
                        setFieldErrors((p) => ({ ...p, amount: '' }))
                    }}
                    className={`${INPUT_BASE_CLASS} font-bold`}
                  />
                )}
              </Field>
            </div>
          )}

          {formError && (
            <div
              role="alert"
              className="error-box flex items-start gap-2.5 rounded-xl px-4 py-3.5 text-sm"
            >
              <AlertCircle
                aria-hidden="true"
                className="mt-0.5 h-4 w-4 shrink-0"
              />
              <span>{formError}</span>
            </div>
          )}

          {onGoToProducts && (
            <div className="border-t border-white/[0.08] pt-3 text-center">
              <button
                type="button"
                onClick={onGoToProducts}
                className="group inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 px-2 text-[13px] font-medium text-muted underline-offset-4 transition-colors duration-150 hover:text-ink hover:underline"
              >
                <span>Mau bonus suara? Lihat produk Telkomsel</span>
                <ArrowRight
                  aria-hidden="true"
                  className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
                />
              </button>
            </div>
          )}
        </form>
      )}
    </Modal>
  )
}
