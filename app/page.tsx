'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabaseClient'
import { useRouter } from 'next/navigation'

const subjectColors: Record<string, string> = {
  'Algebra 2': '#2563EB',
  'Chemistry': '#16A34A',
  'Spanish 1': '#EA580C',
  'Rhetoric of Journalism': '#92400E',
  'Health & Life Skills': '#DC2626',
  'Economics': '#0D9488',
  'Personal Finance': '#7C3AED',
}
const getSubjectColor = (subject: string | null) => subjectColors[subject || ''] || '#6B7280'

type Assignment = {
  id: string
  title: string
  subject: string | null
  status: 'pending' | 'completed'
  grade: string | null
  feedback: string | null
  due_date: string | null
  completed_date: string | null
  photo_url?: string | null
  photo_paths?: string[] | null
  submitted_at?: string | null
  attachments?: { name: string; path: string }[] | null
  skipped_dates?: string[] | null
}

type Purchase = {
  id: string
  name: string
  cost: number
  icon: string
  purchasedAt: string
  fulfilled: boolean
}

const NY_TZ = 'America/New_York'

function getNYDateString(date = new Date()) {
  return date.toLocaleDateString('en-CA', { timeZone: NY_TZ })
}

function parseLocalDate(dateStr: string) {
  const [y, m, d] = dateStr.split('-').map(Number)
  return new Date(y, m - 1, d) // local calendar date, no UTC shift
}

function formatNYDateTime(iso: string) {
  return new Date(iso).toLocaleString('en-US', {
    timeZone: NY_TZ,
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  })
}

function formatNYDate(dateStr: string) {
  return new Date(dateStr + 'T12:00:00').toLocaleDateString('en-US', {
    timeZone: NY_TZ,
    month: 'short',
    day: 'numeric',
  })
}

function extractLessonNumber(title: string): number {
  const match = title.match(/(\d+)/)
  return match ? parseInt(match[1], 10) : 0
}

function sortAssignments(list: Assignment[]) {
  return [...list].sort((a, b) => {
    const subA = a.subject || ''
    const subB = b.subject || ''
    if (subA !== subB) return subA.localeCompare(subB)
    return extractLessonNumber(a.title) - extractLessonNumber(b.title)
  })
}

export default function Home() {
  const [assignments, setAssignments] = useState<Assignment[]>([])
  const [loading, setLoading] = useState(true)
  const [user, setUser] = useState<any>(null)
  const [uploading, setUploading] = useState<string | null>(null)
  const [uploadProgress, setUploadProgress] = useState('')
  const [successId, setSuccessId] = useState<string | null>(null)
  const [emeralds, setEmeralds] = useState(() => {
  if (typeof window === 'undefined') return 0
  const saved = localStorage.getItem('hilton-emeralds')
  return saved ? parseInt(saved, 10) || 0 : 0
})
  const [tasks, setTasks] = useState({
    loggedIn: false,
    madeBed: false,
    breakfast: false,
    threeUploads: false,
    exercise: false,
  })
  const [emeraldAnim, setEmeraldAnim] = useState(false)
  const [purchases, setPurchases] = useState<Purchase[]>(() => {
  if (typeof window === 'undefined') return []
  const saved = localStorage.getItem('hilton-purchases')
  return saved ? JSON.parse(saved) : []
})

const [pendingView, setPendingView] = useState<'day' | 'subject'>(() => {
  if (typeof window === 'undefined') return 'day'
  return (localStorage.getItem('pending-view') as 'day' | 'subject') || 'day'
})

useEffect(() => {
  localStorage.setItem('pending-view', pendingView)
}, [pendingView])

  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({})
  const [weekView, setWeekView] = useState<'this' | 'next'>('this')
  const [selectedDay, setSelectedDay] = useState('Monday')
  const router = useRouter()

  useEffect(() => {
  const getUser = async () => {
    const { data: { user } } = await supabase.auth.getUser()
    setUser(user)
    if (!user) { router.push('/login'); return }
    fetchAssignments()
  }
  getUser()
}, [router])

  useEffect(() => {
    localStorage.setItem('hilton-emeralds', emeralds.toString())
  }, [emeralds])
useEffect(() => {
  localStorage.setItem('hilton-purchases', JSON.stringify(purchases))
}, [purchases])

  const fetchAssignments = async () => {
    const { data, error } = await supabase.from('assignments').select('*').order('due_date', { ascending: true })
    if (!error && data) {
      setAssignments(data)
      generateSignedUrls(data)
    }
    setLoading(false)
  }

  const generateSignedUrls = async (data: Assignment[]) => {
    const urls: Record<string, string> = {}
    for (const a of data) {
      if (a.attachments?.length) {
        for (const att of a.attachments) {
          const { data: signed } = await supabase.storage.from('assignment-files').createSignedUrl(att.path, 3600)
          if (signed?.signedUrl) urls[att.path] = signed.signedUrl
        }
      }
    }
    setSignedUrls(urls)
  }

  const handleUpload = async (assignmentId: string, files: FileList) => {
    setUploading(assignmentId)
    const fileArray = Array.from(files)
    const uploadedNames: string[] = []
    let firstPublicUrl = ''
    try {
      for (let i = 0; i < fileArray.length; i++) {
        setUploadProgress(`Uploading ${i + 1} of ${fileArray.length}...`)
        const file = fileArray[i]
        const fileExt = file.name.split('.').pop()
        const fileName = `${assignmentId}-${Date.now()}-${Math.random().toString(36).slice(2)}.${fileExt}`
        const { error } = await supabase.storage.from('work-uploads').upload(fileName, file)
        if (error) throw error
        uploadedNames.push(fileName)
        if (i === 0) {
          const { data } = supabase.storage.from('work-uploads').getPublicUrl(fileName)
          firstPublicUrl = data.publicUrl
        }
      }
      const { error } = await supabase.rpc('record_submission', {
        assignment_id: assignmentId,
        file_names: uploadedNames,
        first_public_url: firstPublicUrl,
      })
      if (error) throw error
      setSuccessId(assignmentId)
      setTimeout(() => setSuccessId(null), 4000)
    } catch (err: any) {
      alert('Upload failed: ' + (err.message || err))
    } finally {
      setUploading(null)
      setUploadProgress('')
      fetchAssignments()
    }
  }

  const handleTurnIn = async (assignmentId: string) => {
    const { error } = await supabase.rpc('turn_in', { assignment_id: assignmentId })
    if (error) alert('Failed: ' + error.message)
    else fetchAssignments()
  }

  const handleSkipToday = async (assignmentId: string, dayName: string) => {
    const { error } = await supabase.rpc('skip_day', { assignment_id: assignmentId, day_name: dayName })
    if (error) alert('Failed: ' + error.message)
    else fetchAssignments()
  }

  const getStars = (g: string) => {
    const n = parseFloat(g)
    if (isNaN(n)) return ''
    if (n >= 95) return '★★★'
    if (n >= 90) return '★★'
    if (n >= 80) return '★'
    return ''
  }

  const earnEmerald = (key: keyof typeof tasks) => {
    if (tasks[key]) return
    setTasks(p => ({ ...p, [key]: true }))
    setEmeralds(e => e + 1)
    setEmeraldAnim(true)
    setTimeout(() => setEmeraldAnim(false), 1500)
  }

  const purchaseItem = (name: string, cost: number, icon: string) => {
    if (emeralds < cost) return alert('Not enough emeralds')
    setEmeralds(e => e - cost)
    setPurchases(p => [{ id: Date.now().toString(), name, cost, icon, purchasedAt: new Date().toLocaleString(), fulfilled: false }, ...p])
    alert(`Purchased: ${name}`)
  }

  if (loading) return <div style={{ padding: '2rem', textAlign: 'center' }}>Loading...</div>
  if (!user) return null

  const pending = assignments.filter(a => a.status === 'pending' && a.title !== 'Overall class grade')

  const now = new Date()
const dayOfWeek = now.getDay() // 0 = Sunday

// This week: Sunday through Saturday
const thisSunday = new Date(now)
thisSunday.setDate(now.getDate() - dayOfWeek)
thisSunday.setHours(0, 0, 0, 0)

const thisSaturday = new Date(thisSunday)
thisSaturday.setDate(thisSunday.getDate() + 6)
thisSaturday.setHours(23, 59, 59, 999)

// Next week starts the following Sunday
const nextSunday = new Date(thisSunday)
nextSunday.setDate(thisSunday.getDate() + 7)

  const makeDays = (start: Date) => {
    const days = []
    for (let i = 0; i <= 6; i++) { // 0 = Sunday through 6 = Saturday
      const d = new Date(start)
      d.setDate(start.getDate() + i)
      const name = d.toLocaleDateString('en-US', { weekday: 'long', timeZone: NY_TZ })
      const label = d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: NY_TZ })
      days.push({ 
  key: getNYDateString(d),          // exact date
  label, 
  weekday: d.toLocaleDateString('en-US', { weekday: 'long', timeZone: NY_TZ }),
  date: getNYDateString(d) 
})
    }
    return days
  }
  const thisWeekDays = makeDays(thisSunday)
  const nextWeekDays = makeDays(nextSunday)
  const activeDays = weekView === 'this' ? thisWeekDays : nextWeekDays

  const grouped: Record<string, Assignment[]> = {}

pending.forEach(a => {
  if (!a.due_date) {
    if (!grouped['No Date']) grouped['No Date'] = []
    grouped['No Date'].push(a)
    return
  }
  const due = parseLocalDate(a.due_date)
  const dateKey = getNYDateString(due) // "YYYY-MM-DD"
  if (!grouped[dateKey]) grouped[dateKey] = []
  grouped[dateKey].push(a)
})

  const exercise = pending.find(a => a.title === 'Weekly Exercise Log')
const duolingo = pending.find(a => a.subject === 'Spanish 1' && a.title.toLowerCase().includes('duolingo'))

const injectWeekly = (card: Assignment | undefined, days: typeof thisWeekDays) => {
  if (!card?.due_date) return
  const due = parseLocalDate(card.due_date)
  const dueStr = getNYDateString(due)
  // Only add the card to days that fall in the same Mon–Sat week as its due date
  const weekStart = new Date(due)
  weekStart.setDate(due.getDate() - ((due.getDay() + 6) % 7)) // Monday of that week
  const weekEnd = new Date(weekStart)
  weekEnd.setDate(weekStart.getDate() + 5) // Saturday

  days.forEach(d => {
    const dayDate = parseLocalDate(d.date)
    if (dayDate >= weekStart && dayDate <= weekEnd) {
      if (!grouped[d.key]) grouped[d.key] = []
      if (!grouped[d.key].some(x => x.id === card.id)) {
        grouped[d.key].push(card)
      }
    }
  })
}

injectWeekly(exercise, thisWeekDays)
injectWeekly(exercise, nextWeekDays)
injectWeekly(duolingo, thisWeekDays)
injectWeekly(duolingo, nextWeekDays)

Object.keys(grouped).forEach(dateKey => {
  grouped[dateKey] = sortAssignments(
    grouped[dateKey].filter(a => {
      if (!a.skipped_dates?.length) return true
console.log('dateKey:', dateKey, 'skipped:', a.skipped_dates)
      return !a.skipped_dates.includes(dateKey)
    })
  )
})

// Hide weekly cards on days that have been skipped
Object.keys(grouped).forEach(dateKey => {
  grouped[dateKey] = sortAssignments(
    grouped[dateKey].filter(a => {
      if (!a.skipped_dates?.length) return true
      return !a.skipped_dates.includes(dateKey)
    })
  )
})

  const thisWeekCompleted = assignments
    .filter(a => a.status === 'completed' && a.title !== 'Overall class grade' && a.completed_date && a.completed_date >= getNYDateString(thisSunday))
    .sort((a, b) => (b.submitted_at || b.completed_date || '').localeCompare(a.submitted_at || a.completed_date || ''))

  const overall = assignments
    .filter(a => a.title === 'Overall class grade' && a.subject)
    .sort((a, b) => (a.subject || '').localeCompare(b.subject || ''))

  return (
    <main style={{ maxWidth: '64rem', margin: '0 auto', padding: '1.5rem', background: '#f3f4f6', minHeight: '100vh' }}>
      {successId && <div style={{ position: 'fixed', top: 20, left: '50%', transform: 'translateX(-50%)', background: '#16a34a', color: 'white', padding: '1rem 2rem', borderRadius: 999, fontWeight: 'bold', zIndex: 50 }}>🎉 Upload successful!</div>}
      {emeraldAnim && <div style={{ position: 'fixed', top: 80, left: '50%', transform: 'translateX(-50%)', background: '#059669', color: 'white', padding: '0.75rem 1.5rem', borderRadius: 999, fontWeight: 'bold', zIndex: 50 }}>+1 💎 Emerald</div>}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem', background: 'white', padding: '1rem', borderRadius: 8 }}>
        <h1 style={{ fontSize: '1.875rem', fontWeight: 'bold' }}>Hilton’s Progress Portal</h1>
        <div style={{ fontWeight: 'bold', color: '#059669', fontSize: '1.25rem' }}>💎 Emeralds: {emeralds}</div>
        <button onClick={() => supabase.auth.signOut().then(() => router.push('/login'))} style={{ fontSize: '0.875rem', color: '#4b5563', background: 'none', border: 'none', cursor: 'pointer', textDecoration: 'underline' }}>Sign out</button>
      </div>

      <section style={{ marginBottom: '2.5rem' }}>
        <h2 style={{ fontSize: '1.5rem', fontWeight: 600, marginBottom: '1rem', color: '#059669' }}>💎 Daily Emeralds</h2>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
          <div style={{ background: tasks.loggedIn ? '#d1fae5' : 'white', border: '2px solid #6ee7b7', borderRadius: 12, padding: '1.25rem' }}>
            <div>⏰ Logged in by 9:00 AM (Mon–Thu)</div>
            <button onClick={() => earnEmerald('loggedIn')} disabled={tasks.loggedIn} style={{ marginTop: 12, background: tasks.loggedIn ? '#9ca3af' : '#059669', color: 'white', padding: '0.5rem 1.25rem', borderRadius: 8, border: 'none' }}>{tasks.loggedIn ? '✓ Done' : 'Claim +1 💎'}</button>
          </div>
          <div style={{ background: tasks.madeBed ? '#d1fae5' : 'white', border: '2px solid #6ee7b7', borderRadius: 12, padding: '1.25rem' }}>
            <div>🛏️ Made bed</div>
            <button onClick={() => earnEmerald('madeBed')} disabled={tasks.madeBed} style={{ marginTop: 12, background: tasks.madeBed ? '#9ca3af' : '#059669', color: 'white', padding: '0.5rem 1.25rem', borderRadius: 8, border: 'none' }}>{tasks.madeBed ? '✓ Done' : 'Claim +1 💎'}</button>
          </div>
          <div style={{ background: tasks.breakfast ? '#d1fae5' : 'white', border: '2px solid #6ee7b7', borderRadius: 12, padding: '1.25rem' }}>
            <div>🍳 Well-rounded breakfast</div>
            <button onClick={() => earnEmerald('breakfast')} disabled={tasks.breakfast} style={{ marginTop: 12, background: tasks.breakfast ? '#9ca3af' : '#059669', color: 'white', padding: '0.5rem 1.25rem', borderRadius: 8, border: 'none' }}>{tasks.breakfast ? '✓ Done' : 'Claim +1 💎'}</button>
          </div>
          <div style={{ background: tasks.threeUploads ? '#d1fae5' : 'white', border: '2px solid #6ee7b7', borderRadius: 12, padding: '1.25rem' }}>
            <div>📤 3 assignments uploaded before 12:00 PM</div>
            <button onClick={() => earnEmerald('threeUploads')} disabled={tasks.threeUploads} style={{ marginTop: 12, background: tasks.threeUploads ? '#9ca3af' : '#059669', color: 'white', padding: '0.5rem 1.25rem', borderRadius: 8, border: 'none' }}>{tasks.threeUploads ? '✓ Done' : 'Claim +1 💎'}</button>
          </div>
          <div style={{ background: tasks.exercise ? '#d1fae5' : 'white', border: '2px solid #6ee7b7', borderRadius: 12, padding: '1.25rem' }}>
            <div>🏃 15 min exercise (non-health days)</div>
            <button onClick={() => earnEmerald('exercise')} disabled={tasks.exercise} style={{ marginTop: 12, background: tasks.exercise ? '#9ca3af' : '#059669', color: 'white', padding: '0.5rem 1.25rem', borderRadius: 8, border: 'none' }}>{tasks.exercise ? '✓ Done' : 'Claim +1 💎'}</button>
          </div>
        </div>
      </section>

      <section style={{ marginBottom: '2.5rem' }}>
        <h2 style={{ fontSize: '1.5rem', fontWeight: 600, marginBottom: '1rem', color: '#7c3aed' }}>Level 1 Shop</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '0.75rem' }}>
          {[
            { name: 'Snack food under $3', cost: 5, icon: '🍪' },
            { name: 'Dunkin Donut (1)', cost: 5, icon: '🍩' },
            { name: 'McDonald’s Lunch', cost: 12, icon: '🍔' },
            { name: 'Panda Express Lunch', cost: 18, icon: '🥡' },
            { name: 'Convert to Cash ($1)', cost: 2, icon: '💵' },
          ].sort((a, b) => a.cost - b.cost).map(item => (
            <div key={item.name} style={{ background: 'white', border: '2px solid #c4b5fd', borderRadius: 12, padding: '0.75rem', textAlign: 'center' }}>
              <div style={{ fontSize: '1.75rem' }}>{item.icon}</div>
              <div style={{ fontSize: '0.8rem', fontWeight: 500 }}>{item.name}</div>
              <div style={{ color: '#7c3aed', fontWeight: 600 }}>{item.cost} 💎</div>
              <button onClick={() => purchaseItem(item.name, item.cost, item.icon)} disabled={emeralds < item.cost} style={{ marginTop: 8, background: emeralds >= item.cost ? '#7c3aed' : '#9ca3af', color: 'white', padding: '0.35rem 0.6rem', borderRadius: 6, border: 'none', width: '100%', fontSize: '0.75rem' }}>Purchase</button>
            </div>
          ))}
        </div>
      </section>

{purchases.filter(p => !p.fulfilled).length > 0 && (
  <section style={{ marginBottom: '2.5rem' }}>
    <h2 style={{ fontSize: '1.5rem', fontWeight: '600', marginBottom: '1rem', color: '#b45309' }}>Pending Fulfillment</h2>
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
      {purchases.filter(p => !p.fulfilled).map(p => (
        <div key={p.id} style={{ background: '#fef3c7', border: '2px solid #fbbf24', borderRadius: '0.75rem', padding: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <span style={{ fontSize: '1.25rem', marginRight: '0.5rem' }}>{p.icon}</span>
            <strong>{p.name}</strong> — {p.cost} 💎
            <div style={{ fontSize: '0.875rem', color: '#92400e' }}>{p.purchasedAt}</div>
          </div>
          <button
            onClick={() => setPurchases(prev => prev.map(x => x.id === p.id ? { ...x, fulfilled: true } : x))}
            style={{ background: '#b45309', color: 'white', padding: '0.4rem 1rem', borderRadius: '0.5rem', border: 'none' }}
          >
            Mark Fulfilled
          </button>
        </div>
      ))}
    </div>
  </section>
)}
      <section style={{ marginBottom: '2.5rem' }}>
        <h2 style={{ fontSize: '1.5rem', fontWeight: 600, marginBottom: '1rem' }}>Overall Class Grades</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: '1rem' }}>
          {overall.map(s => (
            <div key={s.subject} style={{ background: '#eff6ff', border: '2px solid #93c5fd', borderRadius: 16, padding: '1.5rem', textAlign: 'center' }}>
              <div>{s.subject}</div>
              <div style={{ fontSize: '2.5rem', fontWeight: 'bold', color: '#1d4ed8' }}>{s.grade}</div>
              <div style={{ fontSize: '2rem', fontWeight: 'bold', color: '#FFD700' }}>{getStars(s.grade || '')}</div>
            </div>
          ))}
        </div>
      </section>

      

<section style={{ marginBottom: '2.5rem' }}>
  <div style={{ display: 'flex', gap: '0.75rem', marginBottom: '1rem', flexWrap: 'wrap', alignItems: 'center' }}>
    <button onClick={() => setPendingView('day')} style={{ padding: '0.6rem 1.4rem', borderRadius: 8, border: 'none', background: pendingView === 'day' ? '#1f2937' : '#e5e7eb', color: pendingView === 'day' ? 'white' : '#374151', fontWeight: 600, fontSize: '1rem', cursor: 'pointer' }}>
      By Day
    </button>
    <button onClick={() => setPendingView('subject')} style={{ padding: '0.6rem 1.4rem', borderRadius: 8, border: 'none', background: pendingView === 'subject' ? '#1f2937' : '#e5e7eb', color: pendingView === 'subject' ? 'white' : '#374151', fontWeight: 600, fontSize: '1rem', cursor: 'pointer' }}>
      By Subject
    </button>
    <button onClick={() => setWeekView('this')} style={{ padding: '0.6rem 1.4rem', borderRadius: 8, border: 'none', background: weekView === 'this' ? '#ea580c' : '#e5e7eb', color: weekView === 'this' ? 'white' : '#374151', fontWeight: 600, fontSize: '1rem', cursor: 'pointer' }}>
      Pending This Week
    </button>
    <button onClick={() => setWeekView('next')} style={{ padding: '0.6rem 1.4rem', borderRadius: 8, border: 'none', background: weekView === 'next' ? '#ea580c' : '#e5e7eb', color: weekView === 'next' ? 'white' : '#374151', fontWeight: 600, fontSize: '1rem', cursor: 'pointer' }}>
      Next Week
    </button>
  </div>

  
{pendingView === 'day' && (
  <>
    <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
      {activeDays.map(d => (
        <button
          key={d.key}
          onClick={() => setSelectedDay(d.key)}
          style={{
            padding: '0.4rem 0.9rem',
            borderRadius: 999,
            border: '2px solid #fdba74',
            background: selectedDay === d.key ? '#ea580c' : 'white',
            color: selectedDay === d.key ? 'white' : '#9a3412',
            fontWeight: 600,
            cursor: 'pointer',
            fontSize: '0.9rem'
          }}
        >
          {d.label}
        </button>
      ))}
    </div>

    <div>
      {(grouped[selectedDay] || []).map(a => (
        <div key={a.id} style={{ background: '#fff7ed', borderLeft: `6px solid ${getSubjectColor(a.subject)}`, borderRadius: 8, padding: '1rem', marginBottom: 12 }}>
          <div style={{ fontWeight: 600 }}>{a.title}</div>
          <span style={{ fontSize: '0.75rem', background: getSubjectColor(a.subject), color: 'white', padding: '0.15rem 0.5rem', borderRadius: 999, float: 'right' }}>
            {a.subject}
          </span>
          {a.due_date && <div style={{ fontSize: '0.9rem' }}>Due: {a.due_date}</div>}
          {a.grade && <div style={{ fontWeight: 600, color: '#ea580c' }}>Grade: {a.grade}</div>}
          {a.feedback && (
            <div style={{ background: 'white', padding: '0.75rem', borderRadius: 6, marginTop: 8 }}>
              <strong>{(a.grade || a.status === 'completed' || a.title.toLowerCase().includes('feedback')) ? 'Feedback:' : 'Instructions:'}</strong>{' '}
              {a.feedback}
            </div>
          )}
          {a.attachments?.length ? (
            <div style={{ marginTop: 8 }}>
              <strong>Worksheets</strong>
              {a.attachments.map(att => signedUrls[att.path] && (
                <a key={att.path} href={signedUrls[att.path]} target="_blank" rel="noreferrer" style={{ display: 'block', marginTop: 4 }}>📄 {att.name}</a>
              ))}
            </div>
          ) : null}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
            {(a.photo_paths || []).concat(a.photo_url && !(a.photo_paths || []).includes(a.photo_url) ? [a.photo_url] : []).map((url, i) => (
              <a key={i} href={url} target="_blank" rel="noreferrer"><img src={url} alt="" style={{ maxWidth: 120, borderRadius: 6 }} /></a>
            ))}
          </div>
          <div style={{ marginTop: 12, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {a.subject === 'Personal Finance' || (a.subject === 'Spanish 1' && a.title.toLowerCase().includes('duolingo')) ? (
              <>
                <button onClick={() => handleTurnIn(a.id)} style={{ background: '#ea580c', color: 'white', padding: '0.5rem 1.25rem', borderRadius: 8, border: 'none' }}>
                  {a.title.toLowerCase().includes('duolingo') ? 'Completed' : 'Turn In'}
                </button>
                {a.title.toLowerCase().includes('duolingo') && (
                  <button onClick={() => {
                    const weekday = activeDays.find(d => d.key === selectedDay)?.weekday || new Date(selectedDay + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long' })
                    handleSkipToday(a.id, weekday)
                  }} style={{ background: '#ea580c', color: 'white', padding: '0.5rem 1.25rem', borderRadius: 8, border: 'none' }}>
                    Skip {activeDays.find(d => d.key === selectedDay)?.weekday || 'day'}
                  </button>
                )}
              </>
            ) : (
              <>
                <input type="file" accept="image/*" multiple onChange={e => e.target.files && handleUpload(a.id, e.target.files)} style={{ display: 'none' }} id={`up-${a.id}`} />
                <label htmlFor={`up-${a.id}`} style={{ background: uploading === a.id ? '#9ca3af' : '#ea580c', color: 'white', padding: '0.5rem 1.25rem', borderRadius: 8, cursor: 'pointer' }}>
                  {uploading === a.id ? uploadProgress || 'Uploading...' : 'Upload Work'}
                </label>
              </>
            )}
            {a.title === 'Weekly Exercise Log' && (
              <button onClick={() => {
                const weekday = activeDays.find(d => d.key === selectedDay)?.weekday || new Date(selectedDay + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long' })
                handleSkipToday(a.id, weekday)
              }} style={{ background: '#ea580c', color: 'white', padding: '0.5rem 1.25rem', borderRadius: 8, border: 'none' }}>
                Skip {activeDays.find(d => d.key === selectedDay)?.weekday || 'day'}
              </button>
            )}
          </div>
        </div>
      ))}
      {(grouped[selectedDay] || []).length === 0 && <p style={{ color: '#6b7280' }}>Nothing pending for this day.</p>}
    </div>
  </>
)}

{pendingView === 'subject' && (
  <div>
    {['Algebra 2', 'Chemistry', 'Spanish 1', 'Rhetoric of Journalism', 'Health & Life Skills', 'Economics', 'Personal Finance']
      .concat(
        Array.from(new Set(pending.map(a => a.subject).filter(Boolean) as string[]))
          .filter(s => !['Algebra 2','Chemistry','Spanish 1','Rhetoric of Journalism','Health & Life Skills','Economics','Personal Finance'].includes(s))
      )
      .map(subject => {
        const cards = pending
          .filter(a => a.subject === subject && a.title !== 'Overall class grade')
          .sort((a, b) => {
            if (!a.due_date) return 1
            if (!b.due_date) return -1
            return a.due_date.localeCompare(b.due_date) || a.title.localeCompare(b.title)
          })
        if (cards.length === 0) return null
        const color = getSubjectColor(subject)
        return (
          <details key={subject} open style={{ marginBottom: '1rem', background: 'white', borderRadius: 12 }}>
            <summary style={{ padding: '1rem', fontWeight: 600, cursor: 'pointer', background: `${color}15`, color }}>
              {subject} ({cards.length})
            </summary>
            <div style={{ padding: '0.5rem 1rem 1rem' }}>
              {cards.map(a => (
                <div key={a.id} style={{ background: '#fff7ed', borderLeft: `6px solid ${color}`, borderRadius: 8, padding: '1rem', marginTop: 12 }}>
                  <div style={{ fontWeight: 600 }}>{a.title}</div>
                  {a.due_date && (
                    <div style={{ fontSize: '0.9rem' }}>
                      Due {parseLocalDate(a.due_date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
                    </div>
                  )}
                  {a.grade && <div style={{ fontWeight: 600, color: '#ea580c' }}>Grade: {a.grade}</div>}
                  {a.feedback && (
                    <div style={{ background: 'white', padding: '0.75rem', borderRadius: 6, marginTop: 8 }}>
                      <strong>
                        {(a.grade || a.status === 'completed' || a.title.toLowerCase().includes('feedback'))
                          ? 'Feedback:'
                          : 'Instructions:'}
                      </strong>{' '}
                      {a.feedback}
                    </div>
                  )}
                  {a.attachments?.length ? (
                    <div style={{ marginTop: 8 }}>
                      <strong>Worksheets</strong>
                      {a.attachments.map(att => signedUrls[att.path] && (
                        <a key={att.path} href={signedUrls[att.path]} target="_blank" rel="noreferrer" style={{ display: 'block', marginTop: 4 }}>📄 {att.name}</a>
                      ))}
                    </div>
                  ) : null}
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
                    {(a.photo_paths || []).concat(a.photo_url && !(a.photo_paths || []).includes(a.photo_url) ? [a.photo_url] : []).map((url, i) => (
                      <a key={i} href={url} target="_blank" rel="noreferrer"><img src={url} alt="" style={{ maxWidth: 120, borderRadius: 6 }} /></a>
                    ))}
                  </div>
                  <div style={{ marginTop: 12, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {a.subject === 'Personal Finance' || (a.subject === 'Spanish 1' && a.title.toLowerCase().includes('duolingo')) ? (
                      <>
                        <button onClick={() => handleTurnIn(a.id)} style={{ background: '#ea580c', color: 'white', padding: '0.5rem 1.25rem', borderRadius: 8, border: 'none' }}>
                          {a.title.toLowerCase().includes('duolingo') ? 'Completed' : 'Turn In'}
                        </button>
                        {a.title.toLowerCase().includes('duolingo') && (
                          <button onClick={() => {
                            const weekday = activeDays.find(d => d.key === selectedDay)?.weekday || new Date(selectedDay + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long' })
                            handleSkipToday(a.id, weekday)
                          }} style={{ background: '#ea580c', color: 'white', padding: '0.5rem 1.25rem', borderRadius: 8, border: 'none' }}>
                            Skip {activeDays.find(d => d.key === selectedDay)?.weekday || 'day'}
                          </button>
                        )}
                      </>
                    ) : (
                      <>
                        <input type="file" accept="image/*" multiple onChange={e => e.target.files && handleUpload(a.id, e.target.files)} style={{ display: 'none' }} id={`up-${a.id}`} />
                        <label htmlFor={`up-${a.id}`} style={{ background: uploading === a.id ? '#9ca3af' : '#ea580c', color: 'white', padding: '0.5rem 1.25rem', borderRadius: 8, cursor: 'pointer' }}>
                          {uploading === a.id ? uploadProgress || 'Uploading...' : 'Upload Work'}
                        </label>
                      </>
                    )}
                    {a.title === 'Weekly Exercise Log' && (
                      <button onClick={() => {
                        const weekday = activeDays.find(d => d.key === selectedDay)?.weekday || new Date(selectedDay + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long' })
                        handleSkipToday(a.id, weekday)
                      }} style={{ background: '#ea580c', color: 'white', padding: '0.5rem 1.25rem', borderRadius: 8, border: 'none' }}>
                        Skip {activeDays.find(d => d.key === selectedDay)?.weekday || 'day'}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </details>
        )
      })}
  </div>
)}

  
              
      </section>

      <section>
        <h2 style={{ fontSize: '1.5rem', fontWeight: 600, marginBottom: '1rem', color: '#16a34a' }}>This Week’s Completed</h2>
        {thisWeekCompleted.map(a => (
          <div key={a.id} style={{ background: '#dcfce7', border: '2px solid #86efac', borderRadius: 12, padding: '1.5rem', marginBottom: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <div style={{ fontWeight: 600, fontSize: '1.25rem' }}>{a.title}</div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: '0.8rem', color: '#6b7280' }}>
                  {a.submitted_at ? `Submitted ${formatNYDateTime(a.submitted_at)}` : a.completed_date ? `Submitted ${formatNYDate(a.completed_date)}` : ''}
                </div>
                {a.grade && <div style={{ fontSize: '1.875rem', fontWeight: 'bold', color: '#15803d' }}>{a.grade}</div>}
              </div>
            </div>
            {a.subject && <div>{a.subject}</div>}
            {a.feedback && <div style={{ background: 'white', padding: '1rem', borderRadius: 8, marginTop: 12 }}><strong>Feedback:</strong> {a.feedback}</div>}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
              {(a.photo_paths || []).concat(a.photo_url && !(a.photo_paths || []).includes(a.photo_url) ? [a.photo_url] : []).map((url, i) => (
                <a key={i} href={url} target="_blank" rel="noreferrer"><img src={url} alt="" style={{ maxWidth: 120, borderRadius: 6 }} /></a>
              ))}
            </div>
          </div>
        ))}
      </section>
    </main>
  )
}