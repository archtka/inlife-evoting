import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import {
  createUniqueBallotCode,
  formatRupiah,
  formatSupabaseError,
} from '../lib/ballot'
import { deleteImageFromStorage } from '../lib/storage'
import Avatar, { ProductImage } from './Avatar'
import ImageUpload from './ImageUpload'
import Button from './ui/Button'
import Card from './ui/Card'
import Field, { INPUT_BASE_CLASS } from './ui/Field'
import GlassPanel from './ui/GlassPanel'
import IconButton from './ui/IconButton'
import SegmentedTabs from './ui/SegmentedTabs'
import Tag from './ui/Tag'

function formatDate(isoString) {
  if (!isoString) return '-'
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return '-'
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

function toDateTimeLocal(isoString) {
  if (!isoString) return ''
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate(),
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function fromDateTimeLocal(localStr) {
  if (!localStr || !localStr.trim()) return null
  const date = new Date(localStr)
  if (Number.isNaN(date.getTime())) return null
  return date.toISOString()
}

function getEventStatusMeta(ev) {
  const now = Date.now()
  const startMs = ev.start_at ? new Date(ev.start_at).getTime() : null
  const endMs = ev.end_at ? new Date(ev.end_at).getTime() : null

  if (ev.status === 'ended' || (endMs && !Number.isNaN(endMs) && now > endMs)) {
    return {
      label: 'Selesai',
      className: 'border border-white/[0.08] text-muted bg-bg/80',
    }
  }
  if (ev.status === 'draft') {
    return {
      label: 'Draft',
      className: 'border border-white/[0.12] text-ink bg-bg/80',
    }
  }
  if (startMs && !Number.isNaN(startMs) && now < startMs) {
    return {
      label: 'Terjadwal',
      className: 'border border-accent/40 text-ink bg-accent/10',
    }
  }
  return {
    label: 'Berjalan',
    className: 'border border-accent/50 bg-accent/15 text-accent',
  }
}

async function selectTableSafely(table, orderColumn, ascending = false) {
  let { data, error } = await supabase
    .from(table)
    .select('*')
    .order(orderColumn, { ascending })

  if (error && error.message?.toLowerCase().includes(orderColumn)) {
    const retry = await supabase.from(table).select('*')
    data = retry.data
    error = retry.error
  }

  if (error) {
    throw new Error(formatSupabaseError(error, table))
  }
  return data ?? []
}

function AdminLoginScreen({ onSignedIn }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [fieldErrors, setFieldErrors] = useState({})
  const [formError, setFormError] = useState('')

  async function handleSubmit(e) {
    e.preventDefault()
    setFormError('')
    const nextErrors = {}

    const trimmedEmail = email.trim()
    if (!trimmedEmail) nextErrors.email = 'Email admin wajib diisi.'
    if (!password) nextErrors.password = 'Kata sandi wajib diisi.'

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors)
      return
    }

    setFieldErrors({})
    setSubmitting(true)
    try {
      const { data, error: signInError } =
        await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        })

      if (signInError) {
        if (signInError.message?.toLowerCase().includes('invalid login')) {
          setFormError('Email atau kata sandi salah. Periksa kembali akun Anda.')
        } else {
          setFormError(
            signInError.message || 'Gagal masuk dengan Supabase Auth.',
          )
        }
        return
      }

      onSignedIn?.(data.session)
    } catch (err) {
      setFormError(err.message || 'Gagal menghubungi server autentikasi.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-[72vh] items-center justify-center py-8">
      <div className="relative w-full max-w-md">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-6 rounded-3xl bg-accent/[0.12] blur-3xl"
        />
        <GlassPanel className="relative p-7 sm:p-9">
          <div>
            <Tag tone="accent">Akses internal</Tag>
            <h1 className="mt-4 text-3xl font-bold text-heading">
              Masuk{' '}
              <span className="heading-serif text-[1.12em] text-accent-hi">
                Admin
              </span>
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              Gunakan akun email dan kata sandi Supabase Auth yang terdaftar di
              tabel admin_users.
            </p>
          </div>

          <form onSubmit={handleSubmit} noValidate className="mt-7 space-y-5">
            <Field label="Email admin" required error={fieldErrors.email}>
              {(id) => (
                <input
                  id={id}
                  type="email"
                  autoComplete="email"
                  autoFocus
                  required
                  aria-required="true"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value)
                    if (fieldErrors.email)
                      setFieldErrors((p) => ({ ...p, email: '' }))
                    if (formError) setFormError('')
                  }}
                  className={INPUT_BASE_CLASS}
                />
              )}
            </Field>

            <Field
              label="Kata sandi"
              required
              error={fieldErrors.password}
              rightSlot={
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-accent underline-offset-4 hover:underline"
                >
                  {showPassword ? (
                    <EyeOff aria-hidden="true" className="h-3.5 w-3.5" />
                  ) : (
                    <Eye aria-hidden="true" className="h-3.5 w-3.5" />
                  )}
                  <span>{showPassword ? 'Sembunyikan' : 'Tampilkan'}</span>
                </button>
              }
            >
              {(id) => (
                <input
                  id={id}
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  aria-required="true"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value)
                    if (fieldErrors.password)
                      setFieldErrors((p) => ({ ...p, password: '' }))
                    if (formError) setFormError('')
                  }}
                  className={INPUT_BASE_CLASS}
                />
              )}
            </Field>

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

            <Button
              type="submit"
              variant="primary"
              withArrow
              disabled={submitting}
              className="w-full"
            >
              {submitting ? 'Memverifikasi akun...' : 'Masuk ke Dashboard Admin'}
            </Button>
          </form>
        </GlassPanel>
      </div>
    </div>
  )
}

const EMPTY_EVENT_FORM = {
  title: '',
  description: '',
  cover_url: '',
  status: 'draft',
  start_at: '',
  end_at: '',
}

const EMPTY_CANDIDATE_FORM = {
  name: '',
  image_url: '',
}

const EMPTY_ENTRY_FORM = {
  event_id: '',
  participant_id: '',
  vote_count: '0',
}

const EMPTY_PACKAGE_FORM = {
  name: '',
  votes: '',
  price: '',
  sort_order: '1',
  is_popular: false,
  is_active: true,
}

const EMPTY_PRODUCT_FORM = {
  name: '',
  description: '',
  price: '',
  bonus_votes: '',
  stock: '',
  image_url: '',
}

const EMPTY_CODE_FORM = {
  buyer_name: '',
  buyer_email: '',
  item_purchased: '',
  total_votes: '10',
  remaining_votes: '10',
}

function AdminDashboard({
  refreshTrigger,
  onDataChanged,
  adminEmail,
  onSignOut,
}) {
  const [activeTab, setActiveTab] = useState('events')
  const [events, setEvents] = useState([])
  const [participants, setParticipants] = useState([])
  const [entries, setEntries] = useState([])
  const [votePackages, setVotePackages] = useState([])
  const [products, setProducts] = useState([])
  const [voteCodes, setVoteCodes] = useState([])

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [globalError, setGlobalError] = useState('')
  const [packagesLoadError, setPackagesLoadError] = useState('')
  const [toast, setToast] = useState({ type: '', message: '' })

  // Tab 1: Event CRUD
  const [eventForm, setEventForm] = useState(EMPTY_EVENT_FORM)
  const [editingEventId, setEditingEventId] = useState(null)
  const [savingEvent, setSavingEvent] = useState(false)
  const [deletingEventId, setDeletingEventId] = useState(null)
  const eventFormRef = useRef(null)

  // Tab 2: Kandidat CRUD
  const [candForm, setCandForm] = useState(EMPTY_CANDIDATE_FORM)
  const [editingCandId, setEditingCandId] = useState(null)
  const [savingCand, setSavingCand] = useState(false)
  const [deletingCandId, setDeletingCandId] = useState(null)
  const candFormRef = useRef(null)

  // Tab 3: Penempatan CRUD
  const [entryForm, setEntryForm] = useState(EMPTY_ENTRY_FORM)
  const [editingEntry, setEditingEntry] = useState(null)
  const [entryFilterEventId, setEntryFilterEventId] = useState('ALL')
  const [savingEntry, setSavingEntry] = useState(false)
  const [deletingEntryId, setDeletingEntryId] = useState(null)
  const entryFormRef = useRef(null)

  // Tab 4: Paket suara CRUD
  const [packageForm, setPackageForm] = useState(EMPTY_PACKAGE_FORM)
  const [editingPackageId, setEditingPackageId] = useState(null)
  const [savingPackage, setSavingPackage] = useState(false)
  const [deletingPackageId, setDeletingPackageId] = useState(null)
  const packageFormRef = useRef(null)

  // Tab 5: Produk Telkomsel CRUD
  const [productForm, setProductForm] = useState(EMPTY_PRODUCT_FORM)
  const [editingProductId, setEditingProductId] = useState(null)
  const [savingProduct, setSavingProduct] = useState(false)
  const [deletingProductId, setDeletingProductId] = useState(null)
  const productFormRef = useRef(null)

  // Tab 6: Riwayat kode suara CRUD
  const [txSearch, setTxSearch] = useState('')
  const [txStatusFilter, setTxStatusFilter] = useState('ALL')
  const [copiedCode, setCopiedCode] = useState('')
  const [codeForm, setCodeForm] = useState(EMPTY_CODE_FORM)
  const [editingCodeRow, setEditingCodeRow] = useState(null)
  const [showManualCodeForm, setShowManualCodeForm] = useState(false)
  const [savingCode, setSavingCode] = useState(false)
  const [deletingCodeId, setDeletingCodeId] = useState(null)
  const codeFormRef = useRef(null)

  function showToast(type, message) {
    setToast({ type, message })
  }

  const loadAllData = useCallback(async () => {
    const [evList, partList, entryList, prodList, codeList] =
      await Promise.all([
        selectTableSafely('events', 'created_at', false),
        selectTableSafely('participants', 'name', true),
        selectTableSafely('event_entries', 'vote_count', false),
        selectTableSafely('products', 'created_at', false),
        selectTableSafely('ballot_codes', 'created_at', false),
      ])

    let pkgList = []
    let pkgError = ''
    try {
      pkgList = await selectTableSafely('vote_packages', 'sort_order', true)
    } catch (err) {
      pkgError = err.message || 'Gagal memuat tabel vote_packages.'
    }

    return {
      events: evList,
      participants: partList,
      entries: entryList,
      votePackages: pkgList,
      packagesLoadError: pkgError,
      products: prodList,
      voteCodes: codeList,
    }
  }, [])

  const applyDashboardData = useCallback((data) => {
    setEvents(data.events)
    setParticipants(data.participants)
    setEntries(data.entries)
    setVotePackages(data.votePackages)
    setPackagesLoadError(data.packagesLoadError)
    setProducts(data.products)
    setVoteCodes(data.voteCodes)
    setGlobalError('')

    setEntryForm((prev) => {
      const hasPrevEvent = data.events.some(
        (ev) => String(ev.id) === String(prev.event_id),
      )
      const hasPrevParticipant = data.participants.some(
        (p) => String(p.id) === String(prev.participant_id),
      )

      return {
        ...prev,
        event_id: hasPrevEvent
          ? String(prev.event_id)
          : data.events[0]?.id !== undefined
            ? String(data.events[0].id)
            : '',
        participant_id: hasPrevParticipant
          ? String(prev.participant_id)
          : data.participants[0]?.id !== undefined
            ? String(data.participants[0].id)
            : '',
      }
    })

    setEntryFilterEventId((prev) => {
      if (prev === 'ALL') return 'ALL'
      return data.events.some((ev) => String(ev.id) === String(prev))
        ? prev
        : 'ALL'
    })
  }, [])

  useEffect(() => {
    let active = true

    loadAllData()
      .then((data) => {
        if (!active) return
        applyDashboardData(data)
      })
      .catch((err) => {
        if (!active) return
        setGlobalError(
          err.message || 'Gagal memuat data dashboard dari Supabase.',
        )
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [loadAllData, applyDashboardData, refreshTrigger])

  async function refreshAll() {
    setRefreshing(true)
    setGlobalError('')
    try {
      const data = await loadAllData()
      applyDashboardData(data)
      return data
    } catch (err) {
      setGlobalError(err.message || 'Gagal memuat ulang data dashboard.')
      return null
    } finally {
      setRefreshing(false)
    }
  }

  const eventMap = useMemo(() => {
    const m = new Map()
    events.forEach((e) => m.set(String(e.id), e))
    return m
  }, [events])

  const participantMap = useMemo(() => {
    const m = new Map()
    participants.forEach((p) => m.set(String(p.id), p))
    return m
  }, [participants])

  // ==================== TAB 1: EVENT ====================
  function handleStartEditEvent(ev) {
    setEditingEventId(ev.id)
    setEventForm({
      title: ev.title ?? '',
      description: ev.description ?? '',
      cover_url: ev.cover_url ?? '',
      status: ev.status || 'draft',
      start_at: toDateTimeLocal(ev.start_at),
      end_at: toDateTimeLocal(ev.end_at),
    })
    setToast({ type: '', message: '' })
    eventFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  function handleCancelEditEvent() {
    setEditingEventId(null)
    setEventForm(EMPTY_EVENT_FORM)
  }

  async function handleSaveEvent(e) {
    e.preventDefault()
    setToast({ type: '', message: '' })

    const trimmedTitle = eventForm.title.trim()
    if (!trimmedTitle) {
      showToast('error', 'Judul event wajib diisi.')
      return
    }

    const startIso = fromDateTimeLocal(eventForm.start_at)
    const endIso = fromDateTimeLocal(eventForm.end_at)
    if (startIso && endIso && new Date(endIso) <= new Date(startIso)) {
      showToast(
        'error',
        'Jadwal selesai harus lebih akhir daripada jadwal mulai.',
      )
      return
    }

    const payload = {
      title: trimmedTitle,
      description: eventForm.description.trim() || null,
      cover_url: eventForm.cover_url.trim() || null,
      status: eventForm.status,
      start_at: startIso,
      end_at: endIso,
    }

    setSavingEvent(true)
    try {
      if (editingEventId) {
        const { error } = await supabase
          .from('events')
          .update(payload)
          .eq('id', editingEventId)
        if (error) throw new Error(formatSupabaseError(error, 'events'))
        showToast('success', `Event "${trimmedTitle}" berhasil diperbarui.`)
      } else {
        const { error } = await supabase.from('events').insert([payload])
        if (error) throw new Error(formatSupabaseError(error, 'events'))
        showToast('success', `Event "${trimmedTitle}" berhasil ditambahkan.`)
      }

      handleCancelEditEvent()
      await refreshAll()
      onDataChanged?.()
    } catch (err) {
      showToast('error', err.message || 'Gagal menyimpan data event.')
    } finally {
      setSavingEvent(false)
    }
  }

  async function handleDeleteEvent(ev) {
    const relatedEntries = entries.filter((item) => item.event_id === ev.id)
    const totalEventVotes = relatedEntries.reduce(
      (sum, item) => sum + (Number(item.vote_count) || 0),
      0,
    )

    const confirmed = window.confirm(
      `Hapus event "${ev.title}"?\n\nDampak: ${relatedEntries.length} penempatan kandidat dengan total ${totalEventVotes.toLocaleString('id-ID')} suara pada event ini akan ikut terhapus secara permanen.`,
    )
    if (!confirmed) return

    setDeletingEventId(ev.id)
    setToast({ type: '', message: '' })

    try {
      const { error } = await supabase.from('events').delete().eq('id', ev.id)
      if (error) throw new Error(formatSupabaseError(error, 'events'))

      if (ev.cover_url) await deleteImageFromStorage(ev.cover_url)
      if (editingEventId === ev.id) handleCancelEditEvent()
      if (editingEntry && String(editingEntry.event_id) === String(ev.id)) {
        setEditingEntry(null)
      }

      showToast('success', `Event "${ev.title}" berhasil dihapus.`)
      await refreshAll()
      onDataChanged?.()
    } catch (err) {
      showToast('error', err.message || 'Gagal menghapus event.')
    } finally {
      setDeletingEventId(null)
    }
  }

  // ==================== TAB 2: KANDIDAT ====================
  function handleStartEditCandidate(p) {
    setEditingCandId(p.id)
    setCandForm({
      name: p.name ?? '',
      image_url: p.image_url ?? '',
    })
    setToast({ type: '', message: '' })
    candFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  function handleCancelEditCandidate() {
    setEditingCandId(null)
    setCandForm(EMPTY_CANDIDATE_FORM)
  }

  async function handleSaveCandidate(e) {
    e.preventDefault()
    setToast({ type: '', message: '' })

    const trimmedName = candForm.name.trim()
    if (!trimmedName) {
      showToast('error', 'Nama kandidat wajib diisi.')
      return
    }

    const payload = {
      name: trimmedName,
      image_url: candForm.image_url.trim() || null,
    }

    setSavingCand(true)
    try {
      if (editingCandId !== null) {
        const { error } = await supabase
          .from('participants')
          .update(payload)
          .eq('id', editingCandId)
        if (error) throw new Error(formatSupabaseError(error, 'participants'))
        showToast('success', `Kandidat "${trimmedName}" berhasil diperbarui.`)
      } else {
        const { error } = await supabase.from('participants').insert([payload])
        if (error) throw new Error(formatSupabaseError(error, 'participants'))
        showToast('success', `Kandidat "${trimmedName}" berhasil ditambahkan.`)
      }

      handleCancelEditCandidate()
      await refreshAll()
      onDataChanged?.()
    } catch (err) {
      showToast('error', err.message || 'Gagal menyimpan data kandidat.')
    } finally {
      setSavingCand(false)
    }
  }

  async function handleDeleteCandidate(p) {
    const placements = entries.filter(
      (item) => String(item.participant_id) === String(p.id),
    )
    const confirmed = window.confirm(
      `Hapus kandidat "${p.name}"?\n\nDampak: kandidat ini juga akan dihapus dari ${placements.length} penempatan event beserta seluruh suaranya.`,
    )
    if (!confirmed) return

    setDeletingCandId(p.id)
    setToast({ type: '', message: '' })

    try {
      const { error } = await supabase
        .from('participants')
        .delete()
        .eq('id', p.id)
      if (error) throw new Error(formatSupabaseError(error, 'participants'))

      if (p.image_url) await deleteImageFromStorage(p.image_url)
      if (editingCandId === p.id) handleCancelEditCandidate()
      if (
        editingEntry &&
        String(editingEntry.participant_id) === String(p.id)
      ) {
        setEditingEntry(null)
      }

      showToast('success', `Kandidat "${p.name}" berhasil dihapus.`)
      await refreshAll()
      onDataChanged?.()
    } catch (err) {
      showToast('error', err.message || 'Gagal menghapus kandidat.')
    } finally {
      setDeletingCandId(null)
    }
  }

  const effectiveEntryEventId = useMemo(() => {
    if (events.some((ev) => String(ev.id) === String(entryForm.event_id))) {
      return String(entryForm.event_id)
    }
    return events[0]?.id !== undefined ? String(events[0].id) : ''
  }, [events, entryForm.event_id])

  const effectiveEntryParticipantId = useMemo(() => {
    if (
      participants.some(
        (p) => String(p.id) === String(entryForm.participant_id),
      )
    ) {
      return String(entryForm.participant_id)
    }
    return participants[0]?.id !== undefined ? String(participants[0].id) : ''
  }, [participants, entryForm.participant_id])

  // ==================== TAB 3: PENEMPATAN ====================
  function handleStartEditEntry(entry) {
    setEditingEntry(entry)
    setEntryForm({
      event_id: String(entry.event_id),
      participant_id: String(entry.participant_id),
      vote_count: String(Number(entry.vote_count) || 0),
    })
    setToast({ type: '', message: '' })
    entryFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  function resetEntryForm(nextEvents = events, nextParticipants = participants) {
    setEditingEntry(null)
    setEntryForm({
      event_id: nextEvents[0]?.id !== undefined ? String(nextEvents[0].id) : '',
      participant_id:
        nextParticipants[0]?.id !== undefined
          ? String(nextParticipants[0].id)
          : '',
      vote_count: '0',
    })
  }

  function handleCancelEditEntry() {
    resetEntryForm()
  }

  async function handleSaveEntry(e) {
    e.preventDefault()
    setToast({ type: '', message: '' })

    const selectedEventId = effectiveEntryEventId
    const selectedParticipantId = effectiveEntryParticipantId

    if (!selectedEventId || !selectedParticipantId) {
      showToast('error', 'Pilih event dan kandidat terlebih dahulu.')
      return
    }

    const matchedEvent = eventMap.get(String(selectedEventId))
    if (!matchedEvent) {
      showToast(
        'error',
        'Event tidak ditemukan. Muat ulang halaman lalu pilih event lagi.',
      )
      await refreshAll()
      return
    }

    const matchedParticipant = participantMap.get(String(selectedParticipantId))
    if (!matchedParticipant) {
      showToast(
        'error',
        'Kandidat tidak ditemukan. Muat ulang halaman lalu pilih kandidat lagi.',
      )
      await refreshAll()
      return
    }

    const parsedVotes = Number.parseInt(entryForm.vote_count, 10)
    if (Number.isNaN(parsedVotes) || parsedVotes < 0) {
      showToast('error', 'Jumlah suara harus berupa angka minimal 0.')
      return
    }

    const duplicate = entries.find(
      (item) =>
        String(item.event_id) === String(matchedEvent.id) &&
        String(item.participant_id) === String(matchedParticipant.id) &&
        item.id !== editingEntry?.id,
    )
    if (duplicate) {
      showToast(
        'error',
        'Kandidat tersebut sudah terpasang pada event yang dipilih.',
      )
      return
    }

    if (editingEntry) {
      const oldVotes = Number(editingEntry.vote_count) || 0
      if (parsedVotes !== oldVotes) {
        const candName = matchedParticipant.name || 'Kandidat'
        const ok = window.confirm(
          `Konfirmasi koreksi suara manual untuk "${candName}"?\n\nSuara akan diubah dari ${oldVotes.toLocaleString('id-ID')} menjadi ${parsedVotes.toLocaleString('id-ID')}.`,
        )
        if (!ok) return
      }
    }

    const payload = {
      event_id: matchedEvent.id,
      participant_id: matchedParticipant.id,
      vote_count: parsedVotes,
    }

    setSavingEntry(true)
    try {
      if (editingEntry) {
        const { error } = await supabase
          .from('event_entries')
          .update(payload)
          .eq('id', editingEntry.id)
        if (error) {
          console.error(
            '[AjakMain Admin] Gagal memperbarui penempatan event_entries:',
            { entryId: editingEntry.id, payload, error },
          )
          throw new Error(formatSupabaseError(error, 'event_entries'))
        }
        showToast('success', 'Penempatan kandidat berhasil diperbarui.')
      } else {
        const { error } = await supabase
          .from('event_entries')
          .insert([payload])
        if (error) {
          console.error(
            '[AjakMain Admin] Gagal menyimpan penempatan event_entries:',
            { payload, error },
          )
          throw new Error(formatSupabaseError(error, 'event_entries'))
        }
        showToast('success', 'Kandidat berhasil dipasang ke event.')
      }

      const freshData = await refreshAll()
      resetEntryForm(
        freshData?.events ?? events,
        freshData?.participants ?? participants,
      )
      onDataChanged?.()
    } catch (err) {
      showToast('error', err.message || 'Gagal menyimpan penempatan kandidat.')
    } finally {
      setSavingEntry(false)
    }
  }

  async function handleDeleteEntry(entry) {
    const candName =
      participantMap.get(String(entry.participant_id))?.name || 'Kandidat'
    const evTitle = eventMap.get(String(entry.event_id))?.title || 'Event'
    const votes = Number(entry.vote_count) || 0

    const confirmed = window.confirm(
      `Lepas kandidat "${candName}" dari event "${evTitle}"?\n\nDampak: ${votes.toLocaleString('id-ID')} suara kandidat ini pada event tersebut akan ikut terhapus (data master kandidat tetap tersimpan).`,
    )
    if (!confirmed) return

    setDeletingEntryId(entry.id)
    setToast({ type: '', message: '' })

    try {
      const { error } = await supabase
        .from('event_entries')
        .delete()
        .eq('id', entry.id)
      if (error) throw new Error(formatSupabaseError(error, 'event_entries'))

      if (editingEntry?.id === entry.id) handleCancelEditEntry()

      showToast(
        'success',
        `Kandidat "${candName}" berhasil dilepas dari "${evTitle}".`,
      )
      await refreshAll()
      onDataChanged?.()
    } catch (err) {
      showToast('error', err.message || 'Gagal melepas penempatan kandidat.')
    } finally {
      setDeletingEntryId(null)
    }
  }

  // ==================== TAB 4: PAKET SUARA (vote_packages) ====================
  function handleStartEditPackage(pkg) {
    setEditingPackageId(pkg.id)
    setPackageForm({
      name: pkg.name ?? '',
      votes: pkg.votes !== undefined ? String(pkg.votes) : '',
      price: pkg.price !== undefined ? String(pkg.price) : '',
      sort_order: pkg.sort_order !== undefined ? String(pkg.sort_order) : '0',
      is_popular: Boolean(pkg.is_popular),
      is_active: Boolean(pkg.is_active),
    })
    setToast({ type: '', message: '' })
    packageFormRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    })
  }

  function handleCancelEditPackage() {
    setEditingPackageId(null)
    setPackageForm({
      ...EMPTY_PACKAGE_FORM,
      sort_order: String(votePackages.length + 1),
    })
  }

  async function handleSavePackage(e) {
    e.preventDefault()
    setToast({ type: '', message: '' })

    const trimmedName = packageForm.name.trim()
    const votes = Number.parseInt(packageForm.votes, 10)
    const price = Number(packageForm.price)
    const sortOrder = Number.parseInt(packageForm.sort_order, 10)

    if (!trimmedName) {
      showToast('error', 'Nama paket suara wajib diisi.')
      return
    }
    if (Number.isNaN(votes) || votes <= 0) {
      showToast('error', 'Jumlah suara harus berupa angka minimal 1.')
      return
    }
    if (Number.isNaN(price) || price < 0) {
      showToast('error', 'Harga harus berupa angka minimal 0.')
      return
    }

    const payload = {
      name: trimmedName,
      votes,
      price,
      sort_order: Number.isNaN(sortOrder) ? 0 : sortOrder,
      is_popular: Boolean(packageForm.is_popular),
      is_active: Boolean(packageForm.is_active),
    }

    setSavingPackage(true)
    try {
      if (editingPackageId) {
        const { error } = await supabase
          .from('vote_packages')
          .update(payload)
          .eq('id', editingPackageId)
        if (error) throw new Error(formatSupabaseError(error, 'vote_packages'))
        showToast('success', `Paket "${trimmedName}" berhasil diperbarui.`)
      } else {
        const { error } = await supabase.from('vote_packages').insert([payload])
        if (error) throw new Error(formatSupabaseError(error, 'vote_packages'))
        showToast('success', `Paket "${trimmedName}" berhasil ditambahkan.`)
      }

      handleCancelEditPackage()
      await refreshAll()
      onDataChanged?.()
    } catch (err) {
      showToast('error', err.message || 'Gagal menyimpan paket suara.')
    } finally {
      setSavingPackage(false)
    }
  }

  async function handleDeletePackage(pkg) {
    const confirmed = window.confirm(
      `Hapus paket suara "${pkg.name}" (${pkg.votes} suara)?\n\nDampak: paket ini tidak lagi tampil di popup Beli suara (kode suara yang sudah dibeli sebelumnya tetap berlaku).`,
    )
    if (!confirmed) return

    setDeletingPackageId(pkg.id)
    setToast({ type: '', message: '' })

    try {
      const { error } = await supabase
        .from('vote_packages')
        .delete()
        .eq('id', pkg.id)
      if (error) throw new Error(formatSupabaseError(error, 'vote_packages'))

      if (editingPackageId === pkg.id) handleCancelEditPackage()

      showToast('success', `Paket "${pkg.name}" berhasil dihapus.`)
      await refreshAll()
      onDataChanged?.()
    } catch (err) {
      showToast('error', err.message || 'Gagal menghapus paket suara.')
    } finally {
      setDeletingPackageId(null)
    }
  }

  // ==================== TAB 5: PRODUK TELKOMSEL ====================
  function handleStartEditProduct(prod) {
    setEditingProductId(prod.id)
    setProductForm({
      name: prod.name ?? '',
      description: prod.description ?? '',
      price:
        prod.price !== undefined && prod.price !== null
          ? String(prod.price)
          : '',
      bonus_votes:
        prod.bonus_votes !== undefined && prod.bonus_votes !== null
          ? String(prod.bonus_votes)
          : '',
      stock:
        prod.stock !== undefined && prod.stock !== null
          ? String(prod.stock)
          : '',
      image_url: prod.image_url ?? '',
    })
    setToast({ type: '', message: '' })
    productFormRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    })
  }

  function handleCancelEditProduct() {
    setEditingProductId(null)
    setProductForm(EMPTY_PRODUCT_FORM)
  }

  async function handleSaveProduct(e) {
    e.preventDefault()
    setToast({ type: '', message: '' })

    const trimmedName = productForm.name.trim()
    const price = Number(productForm.price)
    const bonusVotes = Number.parseInt(productForm.bonus_votes, 10)
    const stock = Number.parseInt(productForm.stock, 10)

    if (!trimmedName) {
      showToast('error', 'Nama produk wajib diisi.')
      return
    }
    if (
      Number.isNaN(price) ||
      price < 0 ||
      Number.isNaN(bonusVotes) ||
      bonusVotes < 0 ||
      Number.isNaN(stock) ||
      stock < 0
    ) {
      showToast('error', 'Harga, bonus suara, dan stok harus angka minimal 0.')
      return
    }

    const payload = {
      name: trimmedName,
      description: productForm.description.trim() || null,
      price,
      bonus_votes: bonusVotes,
      stock,
      image_url: productForm.image_url.trim() || null,
    }

    setSavingProduct(true)
    try {
      if (editingProductId !== null) {
        const { error } = await supabase
          .from('products')
          .update(payload)
          .eq('id', editingProductId)
        if (error) throw new Error(formatSupabaseError(error, 'products'))
        showToast('success', `Produk "${trimmedName}" berhasil diperbarui.`)
      } else {
        const { error } = await supabase.from('products').insert([payload])
        if (error) throw new Error(formatSupabaseError(error, 'products'))
        showToast('success', `Produk "${trimmedName}" berhasil ditambahkan.`)
      }

      handleCancelEditProduct()
      await refreshAll()
      onDataChanged?.()
    } catch (err) {
      showToast('error', err.message || 'Gagal menyimpan produk Telkomsel.')
    } finally {
      setSavingProduct(false)
    }
  }

  async function handleDeleteProduct(prod) {
    const confirmed = window.confirm(
      `Hapus produk Telkomsel "${prod.name}"?\n\nDampak: produk akan hilang dari tab Produk Telkomsel di situs publik (riwayat kode suara yang sudah dibeli tetap tersimpan).`,
    )
    if (!confirmed) return

    setDeletingProductId(prod.id)
    setToast({ type: '', message: '' })

    try {
      const { error } = await supabase
        .from('products')
        .delete()
        .eq('id', prod.id)
      if (error) throw new Error(formatSupabaseError(error, 'products'))

      if (prod.image_url) await deleteImageFromStorage(prod.image_url)
      if (editingProductId === prod.id) handleCancelEditProduct()

      showToast('success', `Produk "${prod.name}" berhasil dihapus.`)
      await refreshAll()
      onDataChanged?.()
    } catch (err) {
      showToast('error', err.message || 'Gagal menghapus produk.')
    } finally {
      setDeletingProductId(null)
    }
  }

  // ==================== TAB 6: RIWAYAT KODE SUARA ====================
  function handleStartEditCode(row) {
    setEditingCodeRow(row)
    setShowManualCodeForm(true)
    setCodeForm({
      buyer_name: row.buyer_name ?? '',
      buyer_email: row.buyer_email ?? '',
      item_purchased: row.item_purchased ?? '',
      total_votes: String(Number(row.total_votes) || 0),
      remaining_votes: String(Number(row.remaining_votes) || 0),
    })
    setToast({ type: '', message: '' })
    codeFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  function handleCancelCodeForm() {
    setEditingCodeRow(null)
    setShowManualCodeForm(false)
    setCodeForm(EMPTY_CODE_FORM)
  }

  async function handleSaveCode(e) {
    e.preventDefault()
    setToast({ type: '', message: '' })

    const trimmedName = codeForm.buyer_name.trim()
    const trimmedContact = codeForm.buyer_email.trim()
    const totalVotes = Number.parseInt(codeForm.total_votes, 10)
    const remainingVotes = Number.parseInt(codeForm.remaining_votes, 10)

    if (!trimmedName) {
      showToast('error', 'Nama pembeli atau penerima wajib diisi.')
      return
    }
    if (
      Number.isNaN(totalVotes) ||
      totalVotes < 0 ||
      Number.isNaN(remainingVotes) ||
      remainingVotes < 0
    ) {
      showToast('error', 'Total kuota dan sisa kuota harus angka minimal 0.')
      return
    }

    setSavingCode(true)
    try {
      if (editingCodeRow) {
        let query = supabase.from('ballot_codes').update({
          buyer_name: trimmedName,
          buyer_email: trimmedContact || null,
          item_purchased: codeForm.item_purchased.trim() || null,
          total_votes: totalVotes,
          remaining_votes: remainingVotes,
        })
        query =
          editingCodeRow.id !== undefined
            ? query.eq('id', editingCodeRow.id)
            : query.eq('code', editingCodeRow.code)

        const { error } = await query
        if (error) throw new Error(formatSupabaseError(error, 'ballot_codes'))
        showToast(
          'success',
          `Kode suara ${editingCodeRow.code} berhasil diperbarui.`,
        )
      } else {
        // Pembuatan kode suara manual oleh admin untuk giveaway atau koreksi kuota
        const created = await createUniqueBallotCode({
          buyerName: trimmedName,
          buyerContact: trimmedContact || '-',
          itemPurchased: codeForm.item_purchased.trim() || 'Kode manual admin',
          votes: totalVotes,
        })

        if (remainingVotes !== totalVotes) {
          const { error: updateErr } = await supabase
            .from('ballot_codes')
            .update({ remaining_votes: remainingVotes })
            .eq('code', created.code)
          if (updateErr) {
            throw new Error(formatSupabaseError(updateErr, 'ballot_codes'))
          }
        }

        showToast(
          'success',
          `Kode suara manual ${created.code} berhasil dibuat.`,
        )
      }

      handleCancelCodeForm()
      await refreshAll()
      onDataChanged?.()
    } catch (err) {
      showToast('error', err.message || 'Gagal menyimpan kode suara.')
    } finally {
      setSavingCode(false)
    }
  }

  async function handleDeleteCode(row) {
    const remaining = Number(row.remaining_votes) || 0
    const confirmed = window.confirm(
      `Hapus kode suara "${row.code}" milik ${row.buyer_name || 'pembeli'}?\n\nDampak: kode ini tidak bisa digunakan lagi dan sisa ${remaining} suara akan hilang secara permanen.`,
    )
    if (!confirmed) return

    const rowKey = row.id ?? row.code
    setDeletingCodeId(rowKey)
    setToast({ type: '', message: '' })

    try {
      let query = supabase.from('ballot_codes').delete()
      query =
        row.id !== undefined
          ? query.eq('id', row.id)
          : query.eq('code', row.code)

      const { error } = await query
      if (error) throw new Error(formatSupabaseError(error, 'ballot_codes'))

      if (
        editingCodeRow &&
        (editingCodeRow.id ?? editingCodeRow.code) === rowKey
      ) {
        handleCancelCodeForm()
      }

      showToast('success', `Kode suara ${row.code} berhasil dihapus.`)
      await refreshAll()
      onDataChanged?.()
    } catch (err) {
      showToast('error', err.message || 'Gagal menghapus kode suara.')
    } finally {
      setDeletingCodeId(null)
    }
  }

  async function handleCopyCode(code) {
    try {
      await navigator.clipboard.writeText(code)
      setCopiedCode(code)
      setTimeout(() => setCopiedCode(''), 1800)
    } catch {
      // Abaikan error clipboard
    }
  }

  const filteredEntries = useMemo(() => {
    return entries.filter(
      (item) =>
        entryFilterEventId === 'ALL' ||
        String(item.event_id) === String(entryFilterEventId),
    )
  }, [entries, entryFilterEventId])

  const filteredCodes = useMemo(() => {
    const q = txSearch.trim().toLowerCase()
    return voteCodes.filter((row) => {
      const remaining = Number(row.remaining_votes) || 0
      const matchesStatus =
        txStatusFilter === 'ALL' ||
        (txStatusFilter === 'ACTIVE' && remaining > 0) ||
        (txStatusFilter === 'EMPTY' && remaining <= 0)
      const matchesQuery =
        !q ||
        (row.code || '').toLowerCase().includes(q) ||
        (row.buyer_name || '').toLowerCase().includes(q) ||
        (row.buyer_email || '').toLowerCase().includes(q) ||
        (row.item_purchased || '').toLowerCase().includes(q)
      return matchesStatus && matchesQuery
    })
  }, [voteCodes, txSearch, txStatusFilter])

  const stats = useMemo(() => {
    const totalVotes = entries.reduce(
      (sum, item) => sum + (Number(item.vote_count) || 0),
      0,
    )
    return {
      events: events.length,
      participants: participants.length,
      entries: entries.length,
      packages: votePackages.length,
      products: products.length,
      codes: voteCodes.length,
      totalVotes,
    }
  }, [events, participants, entries, votePackages, products, voteCodes])

  const tabs = [
    { key: 'events', label: 'Event', count: stats.events },
    { key: 'candidates', label: 'Kandidat', count: stats.participants },
    { key: 'entries', label: 'Penempatan di event', count: stats.entries },
    { key: 'packages', label: 'Paket suara', count: stats.packages },
    {
      key: 'products',
      label: 'Produk Telkomsel',
      count: stats.products,
      tone: 'tsel',
    },
    { key: 'transactions', label: 'Riwayat kode suara', count: stats.codes },
  ]

  return (
    <div className="space-y-6 pb-16">
      {/* Header Dashboard */}
      <GlassPanel className="flex flex-wrap items-center justify-between gap-4 p-6 sm:p-8">
        <div>
          <Tag tone="accent">Panel kontrol</Tag>
          <h1 className="mt-3 text-[28px] font-bold text-heading sm:text-4xl">
            Dashboard{' '}
            <span className="heading-serif text-[1.12em] text-accent-hi">
              Admin
            </span>
          </h1>
          <p className="mt-1 text-sm text-muted">
            Masuk sebagai <strong className="text-ink">{adminEmail}</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <IconButton
            label="Muat ulang data"
            disabled={refreshing}
            onClick={refreshAll}
          >
            <RefreshCw
              className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`}
            />
          </IconButton>

          <Button variant="danger" size="sm" onClick={onSignOut}>
            Keluar
          </Button>
        </div>
      </GlassPanel>

      {/* Ringkasan */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        <Card className="p-4">
          <span className="text-[13px] font-medium text-muted">Event</span>
          <p className="mt-1 text-2xl font-bold text-ink">
            {stats.events}
          </p>
        </Card>
        <Card className="p-4">
          <span className="text-[13px] font-medium text-muted">Kandidat</span>
          <p className="mt-1 text-2xl font-bold text-ink">
            {stats.participants}
          </p>
        </Card>
        <Card className="p-4">
          <span className="text-[13px] font-medium text-muted">Total suara</span>
          <p className="mt-1 text-2xl font-bold text-accent">
            {stats.totalVotes.toLocaleString('id-ID')}
          </p>
        </Card>
        <Card className="p-4">
          <span className="text-[13px] font-medium text-muted">Paket suara</span>
          <p className="mt-1 text-2xl font-bold text-ink">
            {stats.packages}
          </p>
        </Card>
        <Card className="p-4">
          <span className="text-[13px] font-medium text-muted">
            Produk Telkomsel
          </span>
          <p className="mt-1 text-2xl font-bold text-heading">
            {stats.products}
          </p>
        </Card>
        <Card className="p-4">
          <span className="text-[13px] font-medium text-muted">Kode suara</span>
          <p className="mt-1 text-2xl font-bold text-ink">
            {stats.codes}
          </p>
        </Card>
      </div>

      {/* Error & Notifikasi */}
      {globalError && (
        <div
          role="alert"
          className="error-box flex items-start gap-2.5 rounded-2xl px-5 py-4 text-sm"
        >
          <AlertCircle
            aria-hidden="true"
            className="mt-0.5 h-5 w-5 shrink-0"
          />
          <div>
            <p className="font-bold">Gagal terhubung ke Supabase</p>
            <p className="mt-0.5 text-[13px]">{globalError}</p>
          </div>
        </div>
      )}

      {toast.message && (
        <div
          role={toast.type === 'error' ? 'alert' : 'status'}
          className={`flex items-center justify-between gap-3 rounded-2xl border px-5 py-3.5 text-sm font-medium ${
            toast.type === 'success'
              ? 'border-accent/35 bg-accent/[0.12] text-heading'
              : 'error-box'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {toast.type === 'success' ? (
              <CheckCircle2
                aria-hidden="true"
                className="mt-0.5 h-4 w-4 shrink-0 text-accent"
              />
            ) : (
              <AlertCircle
                aria-hidden="true"
                className="mt-0.5 h-4 w-4 shrink-0"
              />
            )}
            <span>{toast.message}</span>
          </div>
          <IconButton
            label="Tutup notifikasi"
            onClick={() => setToast({ type: '', message: '' })}
          >
            <X className="h-4 w-4" />
          </IconButton>
        </div>
      )}

      {/* 6 Tab */}
      <SegmentedTabs
        tabs={tabs}
        activeKey={activeTab}
        onChange={(nextKey) => {
          setActiveTab(nextKey)
          setToast({ type: '', message: '' })
        }}
        ariaLabel="Menu Dashboard Admin"
        className="w-full rounded-2xl"
      />

      {loading ? (
        <GlassPanel className="space-y-4 p-6">
          <div className="skeleton h-8 w-56 rounded-xl" />
          <div className="skeleton h-14 w-full rounded-xl" />
          <div className="skeleton h-14 w-full rounded-xl" />
          <div className="skeleton h-14 w-full rounded-xl" />
        </GlassPanel>
      ) : (
        <>
          {/* ==================== TAB 1: EVENT ==================== */}
          {activeTab === 'events' && (
            <div className="space-y-6">
              <Card ref={eventFormRef} as="section" className="p-6">
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-lg font-bold text-ink">
                    {editingEventId ? 'Ubah event' : 'Tambah event baru'}
                  </h2>
                  {editingEventId && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={handleCancelEditEvent}
                    >
                      Batal ubah
                    </Button>
                  )}
                </div>

                <form
                  onSubmit={handleSaveEvent}
                  className="grid grid-cols-1 gap-4 md:grid-cols-12"
                >
                  <Field label="Judul event" required className="md:col-span-6">
                    {(id) => (
                      <input
                        id={id}
                        type="text"
                        required
                        aria-required="true"
                        autoComplete="off"
                        value={eventForm.title}
                        onChange={(e) =>
                          setEventForm((prev) => ({
                            ...prev,
                            title: e.target.value,
                          }))
                        }
                        className={INPUT_BASE_CLASS}
                      />
                    )}
                  </Field>

                  <Field label="Status event" required className="md:col-span-6">
                    {(id) => (
                      <select
                        id={id}
                        required
                        aria-required="true"
                        value={eventForm.status}
                        onChange={(e) =>
                          setEventForm((prev) => ({
                            ...prev,
                            status: e.target.value,
                          }))
                        }
                        className={INPUT_BASE_CLASS}
                      >
                        <option value="draft">Draft (belum dibuka)</option>
                        <option value="active">Active (sedang berjalan)</option>
                        <option value="ended">Ended (selesai)</option>
                      </select>
                    )}
                  </Field>

                  <Field
                    label="Deskripsi singkat (opsional)"
                    className="md:col-span-12"
                  >
                    {(id) => (
                      <textarea
                        id={id}
                        rows={2}
                        autoComplete="off"
                        value={eventForm.description}
                        onChange={(e) =>
                          setEventForm((prev) => ({
                            ...prev,
                            description: e.target.value,
                          }))
                        }
                        className={INPUT_BASE_CLASS}
                      />
                    )}
                  </Field>

                  <Field
                    label="Jadwal mulai (opsional)"
                    className="md:col-span-6"
                  >
                    {(id) => (
                      <input
                        id={id}
                        type="datetime-local"
                        value={eventForm.start_at}
                        onChange={(e) =>
                          setEventForm((prev) => ({
                            ...prev,
                            start_at: e.target.value,
                          }))
                        }
                        className={INPUT_BASE_CLASS}
                      />
                    )}
                  </Field>

                  <Field
                    label="Jadwal selesai (opsional)"
                    className="md:col-span-6"
                  >
                    {(id) => (
                      <input
                        id={id}
                        type="datetime-local"
                        value={eventForm.end_at}
                        onChange={(e) =>
                          setEventForm((prev) => ({
                            ...prev,
                            end_at: e.target.value,
                          }))
                        }
                        className={INPUT_BASE_CLASS}
                      />
                    )}
                  </Field>

                  <div className="md:col-span-6">
                    <ImageUpload
                      value={eventForm.cover_url}
                      onChange={(url) =>
                        setEventForm((prev) => ({ ...prev, cover_url: url }))
                      }
                      folder="events"
                      label="Cover event (opsional)"
                      aspectClass="aspect-[16/9]"
                      disabled={savingEvent}
                    />
                  </div>

                  <div className="flex flex-wrap gap-2.5 md:col-span-12">
                    <Button
                      type="submit"
                      variant="primary"
                      disabled={savingEvent}
                    >
                      {savingEvent
                        ? 'Menyimpan...'
                        : editingEventId
                          ? 'Simpan perubahan'
                          : 'Tambah event'}
                    </Button>
                    {editingEventId && (
                      <Button
                        variant="secondary"
                        onClick={handleCancelEditEvent}
                      >
                        Batal
                      </Button>
                    )}
                  </div>
                </form>
              </Card>

              <Card as="section" className="overflow-hidden">
                <div className="border-b border-white/[0.08] px-6 py-4">
                  <h2 className="text-lg font-bold text-ink">
                    Daftar event ({events.length})
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[780px] text-left text-sm">
                    <thead className="border-b border-white/[0.08] bg-bg/45 text-[13px] font-semibold text-muted">
                      <tr>
                        <th className="px-6 py-3.5">Event</th>
                        <th className="px-6 py-3.5">Status</th>
                        <th className="px-6 py-3.5">Jadwal</th>
                        <th className="px-6 py-3.5 text-center">Kandidat</th>
                        <th className="px-6 py-3.5 text-right">Total suara</th>
                        <th className="px-6 py-3.5 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.08]">
                      {events.length === 0 ? (
                        <tr>
                          <td
                            colSpan={6}
                            className="px-6 py-10 text-center text-muted"
                          >
                            Belum ada event voting. Tambahkan event pertama di
                            atas.
                          </td>
                        </tr>
                      ) : (
                        events.map((ev) => {
                          const meta = getEventStatusMeta(ev)
                          const evEntries = entries.filter(
                            (item) => item.event_id === ev.id,
                          )
                          const evVotes = evEntries.reduce(
                            (sum, item) => sum + (Number(item.vote_count) || 0),
                            0,
                          )

                          return (
                            <tr
                              key={ev.id}
                              className={
                                editingEventId === ev.id
                                  ? 'bg-accent/10'
                                  : 'hover:bg-white/[0.04]'
                              }
                            >
                              <td className="px-6 py-4">
                                <div className="flex items-center gap-3">
                                  <div className="h-12 w-16 shrink-0 overflow-hidden rounded-xl border border-white/[0.08] bg-bg">
                                    {ev.cover_url ? (
                                      <img
                                        src={ev.cover_url}
                                        alt={ev.title}
                                        className="h-full w-full object-cover"
                                      />
                                    ) : (
                                      <div className="h-full w-full bg-gradient-to-br from-surface to-bg" />
                                    )}
                                  </div>
                                  <div className="max-w-xs">
                                    <p className="font-bold text-ink">
                                      {ev.title}
                                    </p>
                                    <p className="line-clamp-1 text-[13px] text-muted">
                                      {ev.description || '-'}
                                    </p>
                                  </div>
                                </div>
                              </td>
                              <td className="px-6 py-4">
                                <span
                                  className={`inline-block rounded-full px-3 py-1 text-[13px] font-bold ${meta.className}`}
                                >
                                  {meta.label}
                                </span>
                              </td>
                              <td className="px-6 py-4 text-[13px] text-muted">
                                <p>Mulai: {formatDate(ev.start_at)}</p>
                                <p>Selesai: {formatDate(ev.end_at)}</p>
                              </td>
                              <td className="px-6 py-4 text-center font-bold text-ink">
                                {evEntries.length}
                              </td>
                              <td className="px-6 py-4 text-right font-bold text-accent">
                                {evVotes.toLocaleString('id-ID')}
                              </td>
                              <td className="px-6 py-4 text-right">
                                <div className="inline-flex items-center gap-2">
                                  <Button
                                    variant="secondary"
                                    size="sm"
                                    onClick={() => handleStartEditEvent(ev)}
                                  >
                                    <span className="inline-flex items-center gap-1.5">
                                      <Pencil
                                        aria-hidden="true"
                                        className="h-3.5 w-3.5"
                                      />
                                      Edit
                                    </span>
                                  </Button>
                                  <Button
                                    variant="danger"
                                    size="sm"
                                    disabled={deletingEventId === ev.id}
                                    onClick={() => handleDeleteEvent(ev)}
                                  >
                                    <span className="inline-flex items-center gap-1.5">
                                      <Trash2
                                        aria-hidden="true"
                                        className="h-3.5 w-3.5"
                                      />
                                      {deletingEventId === ev.id
                                        ? 'Menghapus...'
                                        : 'Hapus'}
                                    </span>
                                  </Button>
                                </div>
                              </td>
                            </tr>
                          )
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </Card>
            </div>
          )}

          {/* ==================== TAB 2: KANDIDAT ==================== */}
          {activeTab === 'candidates' && (
            <div className="space-y-6">
              <Card ref={candFormRef} as="section" className="p-6">
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-lg font-bold text-ink">
                    {editingCandId !== null
                      ? 'Ubah data kandidat'
                      : 'Tambah kandidat baru'}
                  </h2>
                  {editingCandId !== null && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={handleCancelEditCandidate}
                    >
                      Batal ubah
                    </Button>
                  )}
                </div>

                <form
                  onSubmit={handleSaveCandidate}
                  className="grid grid-cols-1 gap-4 md:grid-cols-12"
                >
                  <Field
                    label="Nama kandidat"
                    required
                    helper="Foto opsional. Kandidat tanpa foto tampil dengan avatar inisial."
                    className="md:col-span-6"
                  >
                    {(id) => (
                      <input
                        id={id}
                        type="text"
                        required
                        aria-required="true"
                        autoComplete="off"
                        value={candForm.name}
                        onChange={(e) =>
                          setCandForm((prev) => ({
                            ...prev,
                            name: e.target.value,
                          }))
                        }
                        className={INPUT_BASE_CLASS}
                      />
                    )}
                  </Field>

                  <div className="md:col-span-6">
                    <ImageUpload
                      value={candForm.image_url}
                      onChange={(url) =>
                        setCandForm((prev) => ({ ...prev, image_url: url }))
                      }
                      folder="candidates"
                      label="Foto kandidat (opsional)"
                      aspectClass="aspect-[4/3]"
                      disabled={savingCand}
                    />
                  </div>

                  <div className="flex flex-wrap gap-2.5 md:col-span-12">
                    <Button
                      type="submit"
                      variant="primary"
                      disabled={savingCand}
                    >
                      {savingCand
                        ? 'Menyimpan...'
                        : editingCandId !== null
                          ? 'Simpan perubahan'
                          : 'Tambah kandidat'}
                    </Button>
                    {editingCandId !== null && (
                      <Button
                        variant="secondary"
                        onClick={handleCancelEditCandidate}
                      >
                        Batal
                      </Button>
                    )}
                  </div>
                </form>
              </Card>

              <Card as="section" className="overflow-hidden">
                <div className="border-b border-white/[0.08] px-6 py-4">
                  <h2 className="text-lg font-bold text-ink">
                    Daftar kandidat ({participants.length})
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[600px] text-left text-sm">
                    <thead className="border-b border-white/[0.08] bg-bg/45 text-[13px] font-semibold text-muted">
                      <tr>
                        <th className="px-6 py-3.5">Kandidat</th>
                        <th className="px-6 py-3.5">Event yang diikuti</th>
                        <th className="px-6 py-3.5 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.08]">
                      {participants.length === 0 ? (
                        <tr>
                          <td
                            colSpan={3}
                            className="px-6 py-10 text-center text-muted"
                          >
                            Belum ada kandidat. Tambahkan kandidat baru di atas.
                          </td>
                        </tr>
                      ) : (
                        participants.map((p) => {
                          const pEntries = entries.filter(
                            (e) => String(e.participant_id) === String(p.id),
                          )
                          return (
                            <tr
                              key={p.id}
                              className={
                                editingCandId === p.id
                                  ? 'bg-accent/10'
                                  : 'hover:bg-white/[0.04]'
                              }
                            >
                              <td className="px-6 py-4">
                                <div className="flex items-center gap-3">
                                  <Avatar
                                    src={p.image_url}
                                    name={p.name}
                                    variant="circle"
                                    className="h-11 w-11 shrink-0"
                                    textClassName="text-sm"
                                  />
                                  <span className="font-bold text-ink">
                                    {p.name}
                                  </span>
                                </div>
                              </td>
                              <td className="px-6 py-4">
                                {pEntries.length === 0 ? (
                                  <span className="text-[13px] text-muted">
                                    Belum dipasang di event mana pun
                                  </span>
                                ) : (
                                  <div className="flex flex-wrap gap-1.5">
                                    {pEntries.map((entry) => (
                                      <span
                                        key={entry.id}
                                        className="rounded-full border border-accent/40 bg-accent/10 px-2.5 py-0.5 text-[13px] font-semibold text-accent"
                                      >
                                        {eventMap.get(String(entry.event_id))
                                          ?.title || 'Event'}{' '}
                                        ({entry.vote_count})
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </td>
                              <td className="px-6 py-4 text-right">
                                <div className="inline-flex items-center gap-2">
                                  <Button
                                    variant="secondary"
                                    size="sm"
                                    onClick={() => handleStartEditCandidate(p)}
                                  >
                                    <span className="inline-flex items-center gap-1.5">
                                      <Pencil
                                        aria-hidden="true"
                                        className="h-3.5 w-3.5"
                                      />
                                      Edit
                                    </span>
                                  </Button>
                                  <Button
                                    variant="danger"
                                    size="sm"
                                    disabled={deletingCandId === p.id}
                                    onClick={() => handleDeleteCandidate(p)}
                                  >
                                    <span className="inline-flex items-center gap-1.5">
                                      <Trash2
                                        aria-hidden="true"
                                        className="h-3.5 w-3.5"
                                      />
                                      {deletingCandId === p.id
                                        ? 'Menghapus...'
                                        : 'Hapus'}
                                    </span>
                                  </Button>
                                </div>
                              </td>
                            </tr>
                          )
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </Card>
            </div>
          )}

          {/* ==================== TAB 3: PENEMPATAN DI EVENT ==================== */}
          {activeTab === 'entries' && (
            <div className="space-y-6">
              <Card ref={entryFormRef} as="section" className="p-6">
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-lg font-bold text-ink">
                    {editingEntry
                      ? 'Ubah penempatan dan koreksi suara'
                      : 'Pasang kandidat ke event'}
                  </h2>
                  {editingEntry && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={handleCancelEditEntry}
                    >
                      Batal ubah
                    </Button>
                  )}
                </div>

                {events.length === 0 || participants.length === 0 ? (
                  <p className="rounded-xl border border-white/[0.08] bg-bg p-4 text-sm text-muted">
                    Tambahkan minimal 1 event dan 1 kandidat sebelum memasang
                    penempatan.
                  </p>
                ) : (
                  <form
                    onSubmit={handleSaveEntry}
                    className="grid grid-cols-1 gap-4 md:grid-cols-12"
                  >
                    <Field label="Event" required className="md:col-span-5">
                      {(id) => (
                        <select
                          id={id}
                          required
                          aria-required="true"
                          value={effectiveEntryEventId}
                          onChange={(e) =>
                            setEntryForm((prev) => ({
                              ...prev,
                              event_id: e.target.value,
                            }))
                          }
                          className={INPUT_BASE_CLASS}
                        >
                          {events.map((ev) => (
                            <option key={ev.id} value={String(ev.id)}>
                              {ev.title} ({getEventStatusMeta(ev).label})
                            </option>
                          ))}
                        </select>
                      )}
                    </Field>

                    <Field label="Kandidat" required className="md:col-span-4">
                      {(id) => (
                        <select
                          id={id}
                          required
                          aria-required="true"
                          value={effectiveEntryParticipantId}
                          onChange={(e) =>
                            setEntryForm((prev) => ({
                              ...prev,
                              participant_id: e.target.value,
                            }))
                          }
                          className={INPUT_BASE_CLASS}
                        >
                          {participants.map((p) => (
                            <option key={p.id} value={String(p.id)}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                      )}
                    </Field>

                    <Field
                      label="Jumlah suara"
                      required
                      className="md:col-span-3"
                    >
                      {(id) => (
                        <input
                          id={id}
                          type="number"
                          min={0}
                          required
                          aria-required="true"
                          autoComplete="off"
                          value={entryForm.vote_count}
                          onChange={(e) =>
                            setEntryForm((prev) => ({
                              ...prev,
                              vote_count: e.target.value,
                            }))
                          }
                          className={`${INPUT_BASE_CLASS} font-bold`}
                        />
                      )}
                    </Field>

                    <div className="flex flex-wrap gap-2.5 md:col-span-12">
                      <Button
                        type="submit"
                        variant="primary"
                        disabled={savingEntry}
                      >
                        {savingEntry
                          ? 'Menyimpan...'
                          : editingEntry
                            ? 'Simpan perubahan'
                            : 'Pasang ke event'}
                      </Button>
                      {editingEntry && (
                        <Button
                          variant="secondary"
                          onClick={handleCancelEditEntry}
                        >
                          Batal
                        </Button>
                      )}
                    </div>
                  </form>
                )}
              </Card>

              <Card as="section" className="overflow-hidden">
                <div className="flex flex-col gap-3 border-b border-white/[0.08] px-6 py-4 sm:flex-row sm:items-end sm:justify-between">
                  <h2 className="text-lg font-bold text-ink">
                    Daftar penempatan ({filteredEntries.length})
                  </h2>

                  <Field label="Saring event" className="w-full sm:w-64">
                    {(id) => (
                      <select
                        id={id}
                        value={entryFilterEventId}
                        onChange={(e) => setEntryFilterEventId(e.target.value)}
                        className={INPUT_BASE_CLASS}
                      >
                        <option value="ALL">Semua event</option>
                        {events.map((ev) => (
                          <option key={ev.id} value={ev.id}>
                            {ev.title}
                          </option>
                        ))}
                      </select>
                    )}
                  </Field>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[680px] text-left text-sm">
                    <thead className="border-b border-white/[0.08] bg-bg/45 text-[13px] font-semibold text-muted">
                      <tr>
                        <th className="px-6 py-3.5">Kandidat</th>
                        <th className="px-6 py-3.5">Event</th>
                        <th className="px-6 py-3.5 text-right">Jumlah suara</th>
                        <th className="px-6 py-3.5 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.08]">
                      {filteredEntries.length === 0 ? (
                        <tr>
                          <td
                            colSpan={4}
                            className="px-6 py-10 text-center text-muted"
                          >
                            Belum ada penempatan kandidat pada pilihan ini.
                          </td>
                        </tr>
                      ) : (
                        filteredEntries.map((entry) => {
                          const p = participantMap.get(
                            String(entry.participant_id),
                          )
                          const ev = eventMap.get(String(entry.event_id))

                          return (
                            <tr
                              key={entry.id}
                              className={
                                editingEntry?.id === entry.id
                                  ? 'bg-accent/10'
                                  : 'hover:bg-white/[0.04]'
                              }
                            >
                              <td className="px-6 py-4">
                                <div className="flex items-center gap-3">
                                  <Avatar
                                    src={p?.image_url}
                                    name={p?.name || 'Kandidat'}
                                    variant="circle"
                                    className="h-10 w-10 shrink-0"
                                    textClassName="text-[13px]"
                                  />
                                  <span className="font-bold text-ink">
                                    {p?.name || 'Kandidat terhapus'}
                                  </span>
                                </div>
                              </td>
                              <td className="px-6 py-4 font-medium text-ink">
                                {ev?.title || 'Event tidak ditemukan'}
                              </td>
                              <td className="px-6 py-4 text-right font-bold text-accent">
                                {(Number(entry.vote_count) || 0).toLocaleString(
                                  'id-ID',
                                )}
                              </td>
                              <td className="px-6 py-4 text-right">
                                <div className="inline-flex items-center gap-2">
                                  <Button
                                    variant="secondary"
                                    size="sm"
                                    onClick={() => handleStartEditEntry(entry)}
                                  >
                                    <span className="inline-flex items-center gap-1.5">
                                      <Pencil
                                        aria-hidden="true"
                                        className="h-3.5 w-3.5"
                                      />
                                      Edit
                                    </span>
                                  </Button>
                                  <Button
                                    variant="danger"
                                    size="sm"
                                    disabled={deletingEntryId === entry.id}
                                    onClick={() => handleDeleteEntry(entry)}
                                  >
                                    <span className="inline-flex items-center gap-1.5">
                                      <Trash2
                                        aria-hidden="true"
                                        className="h-3.5 w-3.5"
                                      />
                                      {deletingEntryId === entry.id
                                        ? 'Menghapus...'
                                        : 'Hapus'}
                                    </span>
                                  </Button>
                                </div>
                              </td>
                            </tr>
                          )
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </Card>
            </div>
          )}

          {/* ==================== TAB 4: PAKET SUARA (vote_packages) ==================== */}
          {activeTab === 'packages' && (
            <div className="space-y-6">
              {packagesLoadError && (
                <div
                  role="alert"
                  className="error-box rounded-2xl p-4 text-sm"
                >
                  {packagesLoadError}
                </div>
              )}

              <Card ref={packageFormRef} as="section" className="p-6">
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-lg font-bold text-ink">
                    {editingPackageId
                      ? 'Ubah paket suara'
                      : 'Tambah paket suara baru'}
                  </h2>
                  {editingPackageId && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={handleCancelEditPackage}
                    >
                      Batal ubah
                    </Button>
                  )}
                </div>

                <form
                  onSubmit={handleSavePackage}
                  className="grid grid-cols-1 gap-4 md:grid-cols-12"
                >
                  <Field label="Nama paket" required className="md:col-span-5">
                    {(id) => (
                      <input
                        id={id}
                        type="text"
                        required
                        aria-required="true"
                        autoComplete="off"
                        value={packageForm.name}
                        onChange={(e) =>
                          setPackageForm((prev) => ({
                            ...prev,
                            name: e.target.value,
                          }))
                        }
                        className={INPUT_BASE_CLASS}
                      />
                    )}
                  </Field>

                  <Field
                    label="Jumlah suara"
                    required
                    className="md:col-span-2"
                  >
                    {(id) => (
                      <input
                        id={id}
                        type="number"
                        min={1}
                        required
                        aria-required="true"
                        autoComplete="off"
                        value={packageForm.votes}
                        onChange={(e) =>
                          setPackageForm((prev) => ({
                            ...prev,
                            votes: e.target.value,
                          }))
                        }
                        className={INPUT_BASE_CLASS}
                      />
                    )}
                  </Field>

                  <Field label="Harga (Rp)" required className="md:col-span-3">
                    {(id) => (
                      <input
                        id={id}
                        type="number"
                        min={0}
                        required
                        aria-required="true"
                        autoComplete="off"
                        value={packageForm.price}
                        onChange={(e) =>
                          setPackageForm((prev) => ({
                            ...prev,
                            price: e.target.value,
                          }))
                        }
                        className={INPUT_BASE_CLASS}
                      />
                    )}
                  </Field>

                  <Field label="Urutan" required className="md:col-span-2">
                    {(id) => (
                      <input
                        id={id}
                        type="number"
                        min={0}
                        required
                        aria-required="true"
                        autoComplete="off"
                        value={packageForm.sort_order}
                        onChange={(e) =>
                          setPackageForm((prev) => ({
                            ...prev,
                            sort_order: e.target.value,
                          }))
                        }
                        className={INPUT_BASE_CLASS}
                      />
                    )}
                  </Field>

                  <div className="flex flex-wrap items-center gap-6 md:col-span-12">
                    <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm font-medium text-ink">
                      <input
                        type="checkbox"
                        checked={packageForm.is_active}
                        onChange={(e) =>
                          setPackageForm((prev) => ({
                            ...prev,
                            is_active: e.target.checked,
                          }))
                        }
                        className="h-4 w-4 rounded border-line bg-bg accent-accent"
                      />
                      <span>Aktif (tampil di popup Vote)</span>
                    </label>

                    <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm font-medium text-ink">
                      <input
                        type="checkbox"
                        checked={packageForm.is_popular}
                        onChange={(e) =>
                          setPackageForm((prev) => ({
                            ...prev,
                            is_popular: e.target.checked,
                          }))
                        }
                        className="h-4 w-4 rounded border-line bg-bg accent-accent"
                      />
                      <span>Tandai sebagai populer</span>
                    </label>
                  </div>

                  <div className="flex flex-wrap gap-2.5 md:col-span-12">
                    <Button
                      type="submit"
                      variant="primary"
                      disabled={savingPackage}
                    >
                      {savingPackage
                        ? 'Menyimpan...'
                        : editingPackageId
                          ? 'Simpan perubahan'
                          : 'Tambah paket suara'}
                    </Button>
                    {editingPackageId && (
                      <Button
                        variant="secondary"
                        onClick={handleCancelEditPackage}
                      >
                        Batal
                      </Button>
                    )}
                  </div>
                </form>
              </Card>

              <Card as="section" className="overflow-hidden">
                <div className="border-b border-white/[0.08] px-6 py-4">
                  <h2 className="text-lg font-bold text-ink">
                    Daftar paket suara ({votePackages.length})
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[700px] text-left text-sm">
                    <thead className="border-b border-white/[0.08] bg-bg/45 text-[13px] font-semibold text-muted">
                      <tr>
                        <th className="px-6 py-3.5">Urutan</th>
                        <th className="px-6 py-3.5">Nama paket</th>
                        <th className="px-6 py-3.5 text-center">Suara</th>
                        <th className="px-6 py-3.5">Harga</th>
                        <th className="px-6 py-3.5">Status</th>
                        <th className="px-6 py-3.5 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.08]">
                      {votePackages.length === 0 ? (
                        <tr>
                          <td
                            colSpan={6}
                            className="px-6 py-10 text-center text-muted"
                          >
                            Belum ada paket suara. Jalankan
                            migration_vote_packages.sql atau tambah paket di
                            atas.
                          </td>
                        </tr>
                      ) : (
                        votePackages.map((pkg) => (
                          <tr
                            key={pkg.id}
                            className={
                              editingPackageId === pkg.id
                                ? 'bg-accent/10'
                                : 'hover:bg-white/[0.04]'
                            }
                          >
                            <td className="px-6 py-4 font-semibold text-muted">
                              {pkg.sort_order}
                            </td>
                            <td className="px-6 py-4">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-ink">
                                  {pkg.name}
                                </span>
                                {pkg.is_popular && (
                                  <span className="rounded-full bg-accent px-2.5 py-0.5 text-[13px] font-bold text-bg">
                                    Populer
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-6 py-4 text-center font-bold text-accent">
                              {pkg.votes} suara
                            </td>
                            <td className="px-6 py-4 font-bold text-ink">
                              {formatRupiah(pkg.price)}
                            </td>
                            <td className="px-6 py-4">
                              <span
                                className={`inline-block rounded-full px-3 py-0.5 text-[13px] font-bold ${
                                  pkg.is_active
                                    ? 'border border-accent/50 bg-accent/15 text-accent'
                                    : 'border border-line bg-bg text-muted'
                                }`}
                              >
                                {pkg.is_active ? 'Aktif' : 'Nonaktif'}
                              </span>
                            </td>
                            <td className="px-6 py-4 text-right">
                              <div className="inline-flex items-center gap-2">
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => handleStartEditPackage(pkg)}
                                >
                                  <span className="inline-flex items-center gap-1.5">
                                    <Pencil
                                      aria-hidden="true"
                                      className="h-3.5 w-3.5"
                                    />
                                    Edit
                                  </span>
                                </Button>
                                <Button
                                  variant="danger"
                                  size="sm"
                                  disabled={deletingPackageId === pkg.id}
                                  onClick={() => handleDeletePackage(pkg)}
                                >
                                  <span className="inline-flex items-center gap-1.5">
                                    <Trash2
                                      aria-hidden="true"
                                      className="h-3.5 w-3.5"
                                    />
                                    {deletingPackageId === pkg.id
                                      ? 'Menghapus...'
                                      : 'Hapus'}
                                  </span>
                                </Button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </Card>
            </div>
          )}

          {/* ==================== TAB 5: PRODUK TELKOMSEL (TEMA MERAH) ==================== */}
          {activeTab === 'products' && (
            <div className="space-y-6">
              <Card
                ref={productFormRef}
                as="section"
                className="relative overflow-hidden p-6 sm:p-7"
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-20 left-1/2 h-48 w-2/3 -translate-x-1/2 rounded-full bg-tsel/[0.12] blur-3xl"
                />
                <div className="relative mb-5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <Tag tone="tsel">Telkomsel</Tag>
                    <h2 className="mt-2.5 text-lg font-bold text-heading">
                      {editingProductId !== null
                        ? 'Ubah produk Telkomsel'
                        : 'Tambah produk Telkomsel'}
                    </h2>
                  </div>

                  {editingProductId !== null && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={handleCancelEditProduct}
                    >
                      Batal ubah
                    </Button>
                  )}
                </div>

                <form
                  onSubmit={handleSaveProduct}
                  className="grid grid-cols-1 gap-4 md:grid-cols-12"
                >
                  <Field label="Nama produk" required className="md:col-span-6">
                    {(id) => (
                      <input
                        id={id}
                        type="text"
                        required
                        aria-required="true"
                        autoComplete="off"
                        value={productForm.name}
                        onChange={(e) =>
                          setProductForm((prev) => ({
                            ...prev,
                            name: e.target.value,
                          }))
                        }
                        className={INPUT_BASE_CLASS}
                      />
                    )}
                  </Field>

                  <Field label="Harga (Rp)" required className="md:col-span-2">
                    {(id) => (
                      <input
                        id={id}
                        type="number"
                        min={0}
                        required
                        aria-required="true"
                        autoComplete="off"
                        value={productForm.price}
                        onChange={(e) =>
                          setProductForm((prev) => ({
                            ...prev,
                            price: e.target.value,
                          }))
                        }
                        className={INPUT_BASE_CLASS}
                      />
                    )}
                  </Field>

                  <Field label="Bonus suara" required className="md:col-span-2">
                    {(id) => (
                      <input
                        id={id}
                        type="number"
                        min={0}
                        required
                        aria-required="true"
                        autoComplete="off"
                        value={productForm.bonus_votes}
                        onChange={(e) =>
                          setProductForm((prev) => ({
                            ...prev,
                            bonus_votes: e.target.value,
                          }))
                        }
                        className={INPUT_BASE_CLASS}
                      />
                    )}
                  </Field>

                  <Field label="Stok" required className="md:col-span-2">
                    {(id) => (
                      <input
                        id={id}
                        type="number"
                        min={0}
                        required
                        aria-required="true"
                        autoComplete="off"
                        value={productForm.stock}
                        onChange={(e) =>
                          setProductForm((prev) => ({
                            ...prev,
                            stock: e.target.value,
                          }))
                        }
                        className={INPUT_BASE_CLASS}
                      />
                    )}
                  </Field>

                  <Field
                    label="Deskripsi produk (opsional)"
                    className="md:col-span-6"
                  >
                    {(id) => (
                      <textarea
                        id={id}
                        rows={4}
                        autoComplete="off"
                        value={productForm.description}
                        onChange={(e) =>
                          setProductForm((prev) => ({
                            ...prev,
                            description: e.target.value,
                          }))
                        }
                        className={INPUT_BASE_CLASS}
                      />
                    )}
                  </Field>

                  <div className="md:col-span-6">
                    <ImageUpload
                      value={productForm.image_url}
                      onChange={(url) =>
                        setProductForm((prev) => ({ ...prev, image_url: url }))
                      }
                      folder="products"
                      label="Gambar produk (opsional)"
                      aspectClass="aspect-[16/10]"
                      disabled={savingProduct}
                    />
                  </div>

                  <div className="flex flex-wrap gap-2.5 md:col-span-12">
                    <Button
                      type="submit"
                      variant="tsel"
                      disabled={savingProduct}
                    >
                      {savingProduct
                        ? 'Menyimpan...'
                        : editingProductId !== null
                          ? 'Simpan perubahan'
                          : 'Tambah produk'}
                    </Button>
                    {editingProductId !== null && (
                      <Button
                        variant="secondary"
                        onClick={handleCancelEditProduct}
                      >
                        Batal
                      </Button>
                    )}
                  </div>
                </form>
              </Card>

              <Card as="section" className="overflow-hidden">
                <div className="border-b border-white/[0.08] px-6 py-4">
                  <h2 className="text-lg font-bold text-heading">
                    Daftar produk Telkomsel ({products.length})
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[780px] text-left text-sm">
                    <thead className="border-b border-white/[0.08] bg-bg/45 text-[13px] font-semibold text-muted">
                      <tr>
                        <th className="px-6 py-3.5">Produk</th>
                        <th className="px-6 py-3.5">Harga</th>
                        <th className="px-6 py-3.5 text-center">Bonus suara</th>
                        <th className="px-6 py-3.5 text-center">Stok</th>
                        <th className="px-6 py-3.5 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.08]">
                      {products.length === 0 ? (
                        <tr>
                          <td
                            colSpan={5}
                            className="px-6 py-10 text-center text-muted"
                          >
                            Belum ada produk Telkomsel di tabel products.
                          </td>
                        </tr>
                      ) : (
                        products.map((prod) => (
                          <tr
                            key={prod.id}
                            className={
                              editingProductId === prod.id
                                ? 'bg-accent/[0.10]'
                                : 'hover:bg-white/[0.04]'
                            }
                          >
                            <td className="px-6 py-4">
                              <div className="flex items-center gap-3">
                                <div className="h-12 w-16 shrink-0 overflow-hidden rounded-xl border border-white/[0.08]">
                                  <ProductImage
                                    src={prod.image_url}
                                    alt={prod.name}
                                  />
                                </div>
                                <div className="max-w-xs">
                                  <p className="font-bold text-heading">
                                    {prod.name}
                                  </p>
                                  <p className="line-clamp-1 text-[13px] text-muted">
                                    {prod.description || '-'}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="px-6 py-4 font-bold text-heading">
                              {formatRupiah(prod.price)}
                            </td>
                            <td className="px-6 py-4 text-center">
                              <span className="badge-tsel-bonus inline-block rounded-full px-3 py-0.5 text-[13px] font-semibold">
                                +{Number(prod.bonus_votes) || 0} suara
                              </span>
                            </td>
                            <td className="px-6 py-4 text-center">
                              <span
                                className={`inline-block rounded-full px-3 py-0.5 text-[13px] font-bold ${
                                  (Number(prod.stock) || 0) > 0
                                    ? 'border border-accent/40 bg-accent/15 text-accent'
                                    : 'border border-line bg-bg text-muted'
                                }`}
                              >
                                {Number(prod.stock) || 0}
                              </span>
                            </td>
                            <td className="px-6 py-4 text-right">
                              <div className="inline-flex items-center gap-2">
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => handleStartEditProduct(prod)}
                                >
                                  <span className="inline-flex items-center gap-1.5">
                                    <Pencil
                                      aria-hidden="true"
                                      className="h-3.5 w-3.5"
                                    />
                                    Edit
                                  </span>
                                </Button>
                                <Button
                                  variant="danger"
                                  size="sm"
                                  disabled={deletingProductId === prod.id}
                                  onClick={() => handleDeleteProduct(prod)}
                                >
                                  <span className="inline-flex items-center gap-1.5">
                                    <Trash2
                                      aria-hidden="true"
                                      className="h-3.5 w-3.5"
                                    />
                                    {deletingProductId === prod.id
                                      ? 'Menghapus...'
                                      : 'Hapus'}
                                  </span>
                                </Button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </Card>
            </div>
          )}

          {/* ==================== TAB 6: RIWAYAT KODE SUARA ==================== */}
          {activeTab === 'transactions' && (
            <div className="space-y-6">
              {showManualCodeForm && (
                <Card ref={codeFormRef} as="section" className="p-6">
                  <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                    <h2 className="text-lg font-bold text-ink">
                      {editingCodeRow
                        ? `Ubah kode suara (${editingCodeRow.code})`
                        : 'Buat kode suara manual'}
                    </h2>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={handleCancelCodeForm}
                    >
                      Tutup form
                    </Button>
                  </div>

                  <form
                    onSubmit={handleSaveCode}
                    className="grid grid-cols-1 gap-4 md:grid-cols-12"
                  >
                    <Field
                      label="Nama pembeli atau penerima"
                      required
                      className="md:col-span-4"
                    >
                      {(id) => (
                        <input
                          id={id}
                          type="text"
                          required
                          aria-required="true"
                          autoComplete="off"
                          value={codeForm.buyer_name}
                          onChange={(e) =>
                            setCodeForm((prev) => ({
                              ...prev,
                              buyer_name: e.target.value,
                            }))
                          }
                          className={INPUT_BASE_CLASS}
                        />
                      )}
                    </Field>

                    <Field
                      label="Nomor WhatsApp atau kontak (opsional)"
                      className="md:col-span-4"
                    >
                      {(id) => (
                        <input
                          id={id}
                          type="text"
                          autoComplete="off"
                          value={codeForm.buyer_email}
                          onChange={(e) =>
                            setCodeForm((prev) => ({
                              ...prev,
                              buyer_email: e.target.value,
                            }))
                          }
                          className={INPUT_BASE_CLASS}
                        />
                      )}
                    </Field>

                    <Field
                      label="Keterangan item (opsional)"
                      className="md:col-span-4"
                    >
                      {(id) => (
                        <input
                          id={id}
                          type="text"
                          autoComplete="off"
                          value={codeForm.item_purchased}
                          onChange={(e) =>
                            setCodeForm((prev) => ({
                              ...prev,
                              item_purchased: e.target.value,
                            }))
                          }
                          className={INPUT_BASE_CLASS}
                        />
                      )}
                    </Field>

                    <Field
                      label="Total kuota suara"
                      required
                      className="md:col-span-3"
                    >
                      {(id) => (
                        <input
                          id={id}
                          type="number"
                          min={0}
                          required
                          aria-required="true"
                          autoComplete="off"
                          value={codeForm.total_votes}
                          onChange={(e) => {
                            const val = e.target.value
                            setCodeForm((prev) => ({
                              ...prev,
                              total_votes: val,
                              remaining_votes: editingCodeRow
                                ? prev.remaining_votes
                                : val,
                            }))
                          }}
                          className={`${INPUT_BASE_CLASS} font-bold`}
                        />
                      )}
                    </Field>

                    <Field
                      label="Sisa kuota suara"
                      required
                      className="md:col-span-3"
                    >
                      {(id) => (
                        <input
                          id={id}
                          type="number"
                          min={0}
                          required
                          aria-required="true"
                          autoComplete="off"
                          value={codeForm.remaining_votes}
                          onChange={(e) =>
                            setCodeForm((prev) => ({
                              ...prev,
                              remaining_votes: e.target.value,
                            }))
                          }
                          className={`${INPUT_BASE_CLASS} font-bold`}
                        />
                      )}
                    </Field>

                    <div className="flex flex-wrap items-end gap-2.5 md:col-span-6">
                      <Button
                        type="submit"
                        variant="primary"
                        disabled={savingCode}
                      >
                        {savingCode
                          ? 'Menyimpan...'
                          : editingCodeRow
                            ? 'Simpan perubahan'
                            : 'Buat kode suara'}
                      </Button>
                      <Button
                        variant="secondary"
                        onClick={handleCancelCodeForm}
                      >
                        Batal
                      </Button>
                    </div>
                  </form>
                </Card>
              )}

              <Card as="section" className="overflow-hidden">
                <div className="flex flex-col gap-4 border-b border-white/[0.08] px-6 py-4 lg:flex-row lg:items-end lg:justify-between">
                  <div>
                    <h2 className="text-lg font-bold text-ink">
                      Riwayat kode suara
                    </h2>
                    <p className="mt-0.5 text-[13px] text-muted">
                      Menampilkan {filteredCodes.length} dari {voteCodes.length}{' '}
                      kode suara
                    </p>
                  </div>

                  <div className="flex flex-wrap items-end gap-3">
                    <Field label="Cari kode suara" className="w-full sm:w-56">
                      {(id) => (
                        <div className="relative">
                          <Search
                            aria-hidden="true"
                            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
                          />
                          <input
                            id={id}
                            type="search"
                            autoComplete="off"
                            value={txSearch}
                            onChange={(e) => setTxSearch(e.target.value)}
                            className={`${INPUT_BASE_CLASS} pl-10`}
                          />
                        </div>
                      )}
                    </Field>

                    <Field label="Status kuota" className="w-full sm:w-44">
                      {(id) => (
                        <select
                          id={id}
                          value={txStatusFilter}
                          onChange={(e) => setTxStatusFilter(e.target.value)}
                          className={INPUT_BASE_CLASS}
                        >
                          <option value="ALL">Semua status</option>
                          <option value="ACTIVE">Kuota aktif</option>
                          <option value="EMPTY">Kuota habis</option>
                        </select>
                      )}
                    </Field>

                    {/* Tombol buat kode manual untuk kebutuhan giveaway atau koreksi */}
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => {
                        setEditingCodeRow(null)
                        setCodeForm(EMPTY_CODE_FORM)
                        setShowManualCodeForm(true)
                      }}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Plus aria-hidden="true" className="h-4 w-4" />
                        Buat kode manual
                      </span>
                    </Button>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[880px] text-left text-sm">
                    <thead className="border-b border-white/[0.08] bg-bg/45 text-[13px] font-semibold text-muted">
                      <tr>
                        <th className="px-6 py-3.5">Kode suara</th>
                        <th className="px-6 py-3.5">Pembeli / Kontak</th>
                        <th className="px-6 py-3.5">Item</th>
                        <th className="px-6 py-3.5 text-center">Sisa / Total</th>
                        <th className="px-6 py-3.5">Status</th>
                        <th className="px-6 py-3.5">Waktu</th>
                        <th className="px-6 py-3.5 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.08]">
                      {filteredCodes.length === 0 ? (
                        <tr>
                          <td
                            colSpan={7}
                            className="px-6 py-10 text-center text-muted"
                          >
                            {voteCodes.length === 0
                              ? 'Belum ada riwayat kode suara.'
                              : 'Tidak ada kode suara yang cocok dengan pencarian.'}
                          </td>
                        </tr>
                      ) : (
                        filteredCodes.map((row, idx) => {
                          const remaining = Number(row.remaining_votes) || 0
                          const total =
                            row.total_votes !== undefined &&
                            row.total_votes !== null
                              ? Number(row.total_votes)
                              : remaining
                          const rowKey = row.id ?? row.code ?? idx

                          return (
                            <tr key={rowKey} className="hover:bg-white/[0.04]">
                              <td className="px-6 py-4">
                                <div className="flex items-center gap-2">
                                  <span className="rounded-lg border border-accent/35 bg-accent/10 px-2.5 py-1 font-mono text-[13px] font-bold text-accent">
                                    {row.code}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleCopyCode(row.code)}
                                    className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.06] px-3 text-[13px] font-semibold text-muted transition-colors hover:border-accent hover:text-ink"
                                  >
                                    {copiedCode === row.code ? (
                                      <Check
                                        aria-hidden="true"
                                        className="h-3.5 w-3.5 text-accent"
                                      />
                                    ) : (
                                      <Copy
                                        aria-hidden="true"
                                        className="h-3.5 w-3.5"
                                      />
                                    )}
                                    <span>
                                      {copiedCode === row.code
                                        ? 'Tersalin'
                                        : 'Salin'}
                                    </span>
                                  </button>
                                </div>
                              </td>
                              <td className="px-6 py-4">
                                <p className="font-bold text-ink">
                                  {row.buyer_name || '-'}
                                </p>
                                <p className="text-[13px] text-muted">
                                  {row.buyer_email || '-'}
                                </p>
                              </td>
                              <td className="px-6 py-4 text-[13px] text-muted">
                                {row.item_purchased || '-'}
                              </td>
                              <td className="px-6 py-4 text-center font-bold text-ink">
                                {remaining} / {total}
                              </td>
                              <td className="px-6 py-4">
                                <span
                                  className={`inline-block rounded-full px-2.5 py-0.5 text-[13px] font-bold ${
                                    remaining > 0
                                      ? 'border border-accent/50 bg-accent/15 text-accent'
                                      : 'border border-line bg-bg text-muted'
                                  }`}
                                >
                                  {remaining > 0 ? 'Aktif' : 'Habis'}
                                </span>
                              </td>
                              <td className="px-6 py-4 text-[13px] text-muted">
                                {formatDate(row.created_at)}
                              </td>
                              <td className="px-6 py-4 text-right">
                                <div className="inline-flex items-center gap-2">
                                  <Button
                                    variant="secondary"
                                    size="sm"
                                    onClick={() => handleStartEditCode(row)}
                                  >
                                    <span className="inline-flex items-center gap-1.5">
                                      <Pencil
                                        aria-hidden="true"
                                        className="h-3.5 w-3.5"
                                      />
                                      Edit
                                    </span>
                                  </Button>
                                  <Button
                                    variant="danger"
                                    size="sm"
                                    disabled={deletingCodeId === rowKey}
                                    onClick={() => handleDeleteCode(row)}
                                  >
                                    <span className="inline-flex items-center gap-1.5">
                                      <Trash2
                                        aria-hidden="true"
                                        className="h-3.5 w-3.5"
                                      />
                                      {deletingCodeId === rowKey
                                        ? 'Menghapus...'
                                        : 'Hapus'}
                                    </span>
                                  </Button>
                                </div>
                              </td>
                            </tr>
                          )
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </Card>
            </div>
          )}
        </>
      )}
    </div>
  )
}

export default function Admin({ refreshTrigger = 0, onDataChanged }) {
  const [authStatus, setAuthStatus] = useState('checking')
  const [sessionUser, setSessionUser] = useState(null)
  const [authError, setAuthError] = useState('')

  const verifyAdminSession = useCallback(async (session) => {
    if (!session?.user) {
      setSessionUser(null)
      setAuthError('')
      setAuthStatus('signed_out')
      return
    }

    setSessionUser(session.user)
    try {
      const { data: isAdmin, error } = await supabase.rpc('is_admin')

      if (error) {
        setAuthError(formatSupabaseError(error, 'admin_users'))
        setAuthStatus('unauthorized')
        return
      }

      if (!isAdmin) {
        setAuthError(
          `Akun "${session.user.email}" belum memiliki izin akses admin. Hubungi administrator untuk mendaftarkan akun ini.`,
        )
        setAuthStatus('unauthorized')
        return
      }

      setAuthError('')
      setAuthStatus('authorized')
    } catch (err) {
      setAuthError(formatSupabaseError(err, 'admin_users'))
      setAuthStatus('unauthorized')
    }
  }, [])

  useEffect(() => {
    let active = true

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return
      verifyAdminSession(data.session)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return
      verifyAdminSession(session)
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [verifyAdminSession])

  async function handleSignOut() {
    await supabase.auth.signOut()
    setSessionUser(null)
    setAuthError('')
    setAuthStatus('signed_out')
  }

  if (authStatus === 'checking') {
    return (
      <div className="flex min-h-[70vh] flex-col items-center justify-center gap-3 text-sm text-muted">
        <span className="spinner" aria-hidden="true" />
        <span>Memeriksa sesi autentikasi admin...</span>
      </div>
    )
  }

  if (authStatus === 'signed_out') {
    return <AdminLoginScreen onSignedIn={verifyAdminSession} />
  }

  if (authStatus === 'unauthorized') {
    return (
      <div className="flex min-h-[70vh] items-center justify-center py-10">
        <GlassPanel className="w-full max-w-md border-danger/30 p-8 text-center">
          <div className="error-box mx-auto flex h-12 w-12 items-center justify-center rounded-2xl">
            <AlertCircle aria-hidden="true" className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-heading">
            Akses admin ditolak
          </h1>
          <p className="mt-2 text-sm text-danger-soft">{authError}</p>
          <Button
            variant="danger"
            onClick={handleSignOut}
            className="mt-6 w-full"
          >
            Keluar dan ganti akun
          </Button>
        </GlassPanel>
      </div>
    )
  }

  return (
    <AdminDashboard
      refreshTrigger={refreshTrigger}
      onDataChanged={onDataChanged}
      adminEmail={sessionUser?.email || 'Admin'}
      onSignOut={handleSignOut}
    />
  )
}
