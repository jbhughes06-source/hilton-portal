'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabaseClient'
import { useRouter } from 'next/navigation'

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
  photo_urls?: string | null
}

type Purchase = {
  id: string
  name: string
  cost: number
  icon: string
  purchasedAt: string
  fulfilled: boolean
}

export default function Home() {
  const [assignments, setAssignments] = useState<Assignment[]>([])
  const [loading, setLoading] = useState(true)
  const [user, setUser] = useState<any>(null)
  const [uploading, setUploading] = useState<string | null>(null)
  const [successId, setSuccessId] = useState<string | null>(null)
  const [emeralds, setEmeralds] = useState(0)
  const [tasks, setTasks] = useState({
    loggedIn: false,
    madeBed: false,
    breakfast: false,
    threeUploads: false,
    exercise: false,
  })
  const [emeraldAnim, setEmeraldAnim] = useState(false)
  const [purchases, setPurchases] = useState<Purchase[]>([])
  const [openDays, setOpenDays] = useState<Record<string, boolean>>({})
  const router = useRouter()

  useEffect(() => {
    const getUser = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      setUser(user)
      if (!user) {
        router.push('/login')
        return
      }
      fetchAssignments()
    }
    getUser()
  }, [router])

  const fetchAssignments = async () => {
    const { data, error } = await supabase
      .from('assignments')
      .select('*')
      .order('due_date', { ascending: true })

    if (!error && data) setAssignments(data)
    setLoading(false)
  }

  const handleUpload = async (assignmentId: string, files: FileList) => {
    setUploading(assignmentId)
    setSuccessId(null)

    const urls: string[] = []
    for (const file of Array.from(files)) {
      const fileExt = file.name.split('.').pop()
      const fileName = `${assignmentId}-${Date.now()}-${Math.random().toString(36).slice(2)}.${fileExt}`
      const { error: uploadError } = await supabase.storage
        .from('work-uploads')
        .upload(fileName, file)

      if (uploadError) {
        alert('Upload failed: ' + uploadError.message)
        setUploading(null)
        return
      }

      const { data: { publicUrl } } = supabase.storage
        .from('work-uploads')
        .getPublicUrl(fileName)
      urls.push(publicUrl)
    }

    const existing = assignments.find(a => a.id === assignmentId)
    const currentUrls = existing?.photo_urls ? existing.photo_urls.split('|') : []
    const allUrls = [...currentUrls, ...urls].join('|')

    await supabase
      .from('assignments')
      .update({ photo_urls: allUrls, photo_url: urls[0] })
      .eq('id', assignmentId)

    setUploading(null)
    setSuccessId(assignmentId)
    setTimeout(() => setSuccessId(null), 4000)
    fetchAssignments()
  }

  const handleTurnIn = async (assignmentId: string) => {
    const { error } = await supabase
      .from('assignments')
      .update({ 
        status: 'completed', 
        completed_date: new Date().toISOString().split('T')[0] 
      })
      .eq('id', assignmentId)

    if (error) {
      alert('Failed to mark as turned in: ' + error.message)
      return
    }
    fetchAssignments()
  }

  const getStars = (gradeStr: string) => {
    const grade = parseFloat(gradeStr)
    if (isNaN(grade)) return ''
    if (grade >= 95) return '★★★'
    if (grade >= 90) return '★★'
    if (grade >= 80) return '★'
    return ''
  }

  const earnEmerald = (taskKey: keyof typeof tasks) => {
    if (tasks[taskKey]) return
    setTasks(prev => ({ ...prev, [taskKey]: true }))
    setEmeralds(prev => prev + 1)
    setEmeraldAnim(true)
    setTimeout(() => setEmeraldAnim(false), 1500)
  }

  const purchaseItem = (name: string, cost: number, icon: string) => {
    if (emeralds < cost) {
      alert('Not enough emeralds')
      return
    }
    setEmeralds(prev => prev - cost)
    const newPurchase: Purchase = {
      id: Date.now().toString(),
      name,
      cost,
      icon,
      purchasedAt: new Date().toLocaleString(),
      fulfilled: false,
    }
    setPurchases(prev => [newPurchase, ...prev])
    alert(`Purchased: ${name} for ${cost} emeralds`)
  }

  const markFulfilled = (id: string) => {
    setPurchases(prev => prev.map(p => p.id === id ? { ...p, fulfilled: true } : p))
  }

  const getTodaysUploads = () => {
    const today = new Date().toDateString()
    return assignments.filter(a => {
      const urls = a.photo_urls || a.photo_url
      return urls && a.completed_date && new Date(a.completed_date).toDateString() === today
    }).length
  }

  const getThisWeekCompleted = () => {
    const oneWeekAgo = new Date()
    oneWeekAgo.setDate(oneWeekAgo.getDate() - 7)
    return assignments.filter(a =>
      a.status === 'completed' &&
      a.title !== 'Overall class grade' &&
      a.completed_date &&
      new Date(a.completed_date) >= oneWeekAgo
    )
  }

  const toggleDay = (day: string) => {
    setOpenDays(prev => ({ ...prev, [day]: !prev[day] }))
  }

  if (loading) return <div style={{ padding: '2rem', textAlign: 'center' }}>Loading...</div>
  if (!user) return null

  const todaysUploads = getTodaysUploads()
  const canClaimThreeUploads = todaysUploads >= 3 && !tasks.threeUploads
  const thisWeekCompleted = getThisWeekCompleted()

  const overallGrades = assignments
    .filter(a => a.title === 'Overall class grade' && a.subject)
    .map(a => ({ subject: a.subject!, grade: a.grade || '—' }))

  const pending = assignments.filter(a => a.status === 'pending' && a.title !== 'Overall class grade')

  const daysOrder = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const groupedPending: Record<string, Assignment[]> = {}

// First, normal grouping by due date
pending.forEach(a => {
  if (!a.due_date) {
    if (!groupedPending['No Date']) groupedPending['No Date'] = []
    groupedPending['No Date'].push(a)
    return
  }
  const dayName = new Date(a.due_date + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long' })
  if (!groupedPending[dayName]) groupedPending[dayName] = []
  groupedPending[dayName].push(a)
})

// Special case: Weekly Exercise Log appears under every weekday Mon–Sat
const exerciseLog = pending.find(a => a.title === 'Weekly Exercise Log')
if (exerciseLog) {
  ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].forEach(day => {
    if (!groupedPending[day]) groupedPending[day] = []
    // Only add it if it isn’t already in that day’s list
    if (!groupedPending[day].some(a => a.id === exerciseLog.id)) {
      groupedPending[day].push(exerciseLog)
    }
  })
}
    if (!a.due_date) {
      if (!groupedPending['No Date']) groupedPending['No Date'] = []
      groupedPending['No Date'].push(a)
      return
    }
    const dayName = new Date(a.due_date + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long' })
    if (!groupedPending[dayName]) groupedPending[dayName] = []
    groupedPending[dayName].push(a)
  })

  const shopItems = [
    { name: 'Snack food under $3', cost: 5, icon: '🍪' },
    { name: 'Dunkin Donut (1)', cost: 5, icon: '🍩' },
    { name: 'McDonald’s Lunch', cost: 12, icon: '🍔' },
    { name: 'Panda Express Lunch', cost: 18, icon: '🥡' },
    { name: 'Convert to Cash ($1)', cost: 2, icon: '💵' },
  ]

  const getPhotoList = (a: Assignment) => {
    if (a.photo_urls) return a.photo_urls.split('|').filter(Boolean)
    if (a.photo_url) return [a.photo_url]
    return []
  }

  return (
    <main style={{ maxWidth: '64rem', margin: '0 auto', padding: '1.5rem', background: '#f3f4f6', minHeight: '100vh', position: 'relative' }}>
      {successId && (
        <div style={{
          position: 'fixed', top: '20px', left: '50%', transform: 'translateX(-50%)',
          background: '#16a34a', color: 'white', padding: '1rem 2rem', borderRadius: '9999px',
          fontWeight: 'bold', zIndex: 50, boxShadow: '0 4px 12px rgba(0,0,0,0.15)'
        }}>
          🎉 Upload successful! Great job!
        </div>
      )}

      {emeraldAnim && (
        <div style={{
          position: 'fixed', top: '80px', left: '50%', transform: 'translateX(-50%)',
          background: '#059669', color: 'white', padding: '0.75rem 1.75rem', borderRadius: '9999px',
          fontWeight: 'bold', zIndex: 50, fontSize: '1.25rem', boxShadow: '0 4px 12px rgba(0,0,0,0.2)',
          display: 'flex', alignItems: 'center', gap: '0.5rem'
        }}>
          +1 <span style={{ fontSize: '1.5rem' }}>💎</span> Emerald
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem', background: 'white', padding: '1rem', borderRadius: '0.5rem', boxShadow: '0 1px 3px rgba(0,0,0,0.1)' }}>
        <h1 style={{ fontSize: '1.875rem', fontWeight: 'bold' }}>Hilton’s Progress Portal</h1>
        <div style={{ fontWeight: 'bold', color: '#059669', fontSize: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <span style={{ fontSize: '1.75rem' }}>💎</span> Emeralds: {emeralds}
        </div>
        <button
          onClick={async () => {
            await supabase.auth.signOut()
            router.push('/login')
          }}
          style={{ fontSize: '0.875rem', color: '#4b5563', textDecoration: 'underline', background: 'none', border: 'none', cursor: 'pointer' }}
        >
          Sign out
        </button>
      </div>

      <section style={{ marginBottom: '2.5rem' }}>
        <h2 style={{ fontSize: '1.5rem', fontWeight: '600', marginBottom: '1rem', color: '#059669', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          💎 Daily Emeralds
        </h2>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
          <div style={{ background: tasks.loggedIn ? '#d1fae5' : 'white', border: '2px solid #6ee7b7', borderRadius: '0.75rem', padding: '1.25rem', boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: '500' }}>
              <span style={{ fontSize: '1.5rem' }}>⏰</span> Logged in by 9:00 AM (Mon–Thu)
            </div>
            <button onClick={() => earnEmerald('loggedIn')} disabled={tasks.loggedIn}
              style={{ marginTop: '0.75rem', background: tasks.loggedIn ? '#9ca3af' : '#059669', color: 'white', padding: '0.5rem 1.25rem', borderRadius: '0.5rem', border: 'none', fontWeight: '500' }}>
              {tasks.loggedIn ? '✓ Done' : 'Claim +1 💎'}
            </button>
          </div>
          <div style={{ background: tasks.madeBed ? '#d1fae5' : 'white', border: '2px solid #6ee7b7', borderRadius: '0.75rem', padding: '1.25rem', boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: '500' }}>
              <span style={{ fontSize: '1.5rem' }}>🛏️</span> Made bed
            </div>
            <button onClick={() => earnEmerald('madeBed')} disabled={tasks.madeBed}
              style={{ marginTop: '0.75rem', background: tasks.madeBed ? '#9ca3af' : '#059669', color: 'white', padding: '0.5rem 1.25rem', borderRadius: '0.5rem', border: 'none', fontWeight: '500' }}>
              {tasks.madeBed ? '✓ Done' : 'Claim +1 💎'}
            </button>
          </div>
          <div style={{ background: tasks.breakfast ? '#d1fae5' : 'white', border: '2px solid #6ee7b7', borderRadius: '0.75rem', padding: '1.25rem', boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: '500' }}>
              <span style={{ fontSize: '1.5rem' }}>🍳</span> Well-rounded breakfast
            </div>
            <button onClick={() => earnEmerald('breakfast')} disabled={tasks.breakfast}
              style={{ marginTop: '0.75rem', background: tasks.breakfast ? '#9ca3af' : '#059669', color: 'white', padding: '0.5rem 1.25rem', borderRadius: '0.5rem', border: 'none', fontWeight: '500' }}>
              {tasks.breakfast ? '✓ Done' : 'Claim +1 💎'}
            </button>
          </div>
          <div style={{ background: tasks.threeUploads ? '#d1fae5' : 'white', border: '2px solid #6ee7b7', borderRadius: '0.75rem', padding: '1.25rem', boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: '500' }}>
              <span style={{ fontSize: '1.5rem' }}>📤</span> 3 assignments uploaded before 12:00 PM ({todaysUploads}/3)
            </div>
            <button onClick={() => earnEmerald('threeUploads')} disabled={!canClaimThreeUploads}
              style={{ marginTop: '0.75rem', background: tasks.threeUploads ? '#9ca3af' : (canClaimThreeUploads ? '#059669' : '#9ca3af'), color: 'white', padding: '0.5rem 1.25rem', borderRadius: '0.5rem', border: 'none', fontWeight: '500' }}>
              {tasks.threeUploads ? '✓ Done' : 'Claim +1 💎'}
            </button>
          </div>
          <div style={{ background: tasks.exercise ? '#d1fae5' : 'white', border: '2px solid #6ee7b7', borderRadius: '0.75rem', padding: '1.25rem', boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: '500' }}>
              <span style={{ fontSize: '1.5rem' }}>🏃</span> 15 min exercise (non-health days)
            </div>
            <button onClick={() => earnEmerald('exercise')} disabled={tasks.exercise}
              style={{ marginTop: '0.75rem', background: tasks.exercise ? '#9ca3af' : '#059669', color: 'white', padding: '0.5rem 1.25rem', borderRadius: '0.5rem', border: 'none', fontWeight: '500' }}>
              {tasks.exercise ? '✓ Done' : 'Claim +1 💎'}
            </button>
          </div>
        </div>
      </section>

      <section style={{ marginBottom: '2.5rem' }}>
        <h2 style={{ fontSize: '1.5rem', fontWeight: '600', marginBottom: '1rem', color: '#7c3aed' }}>Level 1 Shop</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '0.75rem' }}>
          {shopItems.map(item => (
            <div key={item.name} style={{ background: 'white', border: '2px solid #c4b5fd', borderRadius: '0.75rem', padding: '0.75rem', textAlign: 'center', boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
              <div style={{ fontSize: '1.75rem' }}>{item.icon}</div>
              <div style={{ fontSize: '0.8rem', fontWeight: '500', margin: '0.25rem 0', lineHeight: '1.2' }}>{item.name}</div>
              <div style={{ color: '#7c3aed', fontWeight: '600', fontSize: '0.9rem' }}>{item.cost} 💎</div>
              <button
                onClick={() => purchaseItem(item.name, item.cost, item.icon)}
                disabled={emeralds < item.cost}
                style={{
                  marginTop: '0.5rem',
                  background: emeralds >= item.cost ? '#7c3aed' : '#9ca3af',
                  color: 'white',
                  padding: '0.35rem 0.6rem',
                  borderRadius: '0.4rem',
                  border: 'none',
                  fontSize: '0.75rem',
                  fontWeight: '500',
                  width: '100%'
                }}
              >
                Purchase
              </button>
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
                  onClick={() => markFulfilled(p.id)}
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
        <h2 style={{ fontSize: '1.5rem', fontWeight: '600', marginBottom: '1rem' }}>Overall Class Grades</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: '1rem' }}>
          {overallGrades.map(s => (
            <div key={s.subject} style={{ background: '#eff6ff', border: '2px solid #93c5fd', borderRadius: '1rem', padding: '1.5rem', textAlign: 'center' }}>
              <div style={{ fontSize: '1rem', fontWeight: '500' }}>{s.subject}</div>
              <div style={{ fontSize: '2.5rem', fontWeight: 'bold', color: '#1d4ed8', marginTop: '0.5rem' }}>{s.grade}</div>
              <div style={{ fontSize: '2rem', fontWeight: 'bold', color: '#FFD700', marginTop: '0.5rem', textShadow: '0 0 2px #b8860b' }}>{getStars(s.grade)}</div>
            </div>
          ))}
        </div>
      </section>

      <section style={{ marginBottom: '2.5rem' }}>
        <h2 style={{ fontSize: '1.5rem', fontWeight: '600', marginBottom: '1rem', color: '#ea580c' }}>Pending</h2>
        {pending.length === 0 ? (
          <p style={{ color: '#6b7280' }}>Nothing pending right now.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {daysOrder.filter(day => groupedPending[day]).map(day => (
              <div key={day} style={{ background: 'white', border: '2px solid #fdba74', borderRadius: '0.75rem', overflow: 'hidden' }}>
                <button
                  onClick={() => toggleDay(day)}
                  style={{ width: '100%', textAlign: 'left', padding: '1rem 1.25rem', background: '#ffedd5', border: 'none', fontWeight: '600', fontSize: '1.1rem', cursor: 'pointer', display: 'flex', justifyContent: 'space-between' }}
                >
                  {day} <span>{openDays[day] ? '▲' : '▼'}</span>
                </button>
                {openDays[day] && (
                  <div style={{ padding: '0.5rem 1rem 1rem' }}>
                    {groupedPending[day].map(a => (
                      <div key={a.id} style={{ background: '#fff7ed', border: '1px solid #fed7aa', borderRadius: '0.5rem', padding: '1rem', marginTop: '0.75rem' }}>
                        <div style={{ fontWeight: '600' }}>{a.title}</div>
                        {a.subject && <div style={{ fontSize: '0.9rem', color: '#374151' }}>{a.subject}</div>}
                        {a.due_date && <div style={{ fontSize: '0.9rem', color: '#4b5563' }}>Due: {a.due_date}</div>}
                        {a.grade && <div style={{ fontSize: '0.9rem', fontWeight: '600', marginTop: '0.25rem' }}>Grade: {a.grade}</div>}
                        {a.feedback && (
                          <div style={{ marginTop: '0.5rem', fontSize: '0.9rem', background: 'white', padding: '0.75rem', borderRadius: '0.4rem', border: '1px solid #fed7aa' }}>
                            <strong>Feedback:</strong> {a.feedback}
                          </div>
                        )}
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: '0.5rem' }}>
                          {getPhotoList(a).map((url, i) => (
                            <img key={i} src={url} alt={`Photo ${i+1}`} style={{ maxWidth: '120px', borderRadius: '0.4rem' }} />
                          ))}
                        </div>
                        <div style={{ marginTop: '0.75rem' }}>
                          {a.subject === 'Personal Finance' ? (
                            <button 
                              onClick={() => handleTurnIn(a.id)}
                              style={{ background: '#ea580c', color: 'white', padding: '0.5rem 1.25rem', borderRadius: '0.5rem', border: 'none', cursor: 'pointer' }}
                            >
                              Turn In
                            </button>
                          ) : (
                            <>
                              <input 
                                type="file" 
                                accept="image/*" 
                                multiple
                                capture="environment" 
                                onChange={(e) => { if (e.target.files) handleUpload(a.id, e.target.files) }} 
                                style={{ display: 'none' }} 
                                id={`upload-${a.id}`} 
                              />
                              <label htmlFor={`upload-${a.id}`} style={{ background: uploading === a.id ? '#9ca3af' : '#ea580c', color: 'white', padding: '0.5rem 1.25rem', borderRadius: '0.5rem', cursor: 'pointer', display: 'inline-block' }}>
                                {uploading === a.id ? 'Uploading...' : 'Upload Work'}
                              </label>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {groupedPending['No Date'] && (
              <div style={{ background: 'white', border: '2px solid #fdba74', borderRadius: '0.75rem', padding: '1rem' }}>
                <strong>No Due Date</strong>
                {groupedPending['No Date'].map(a => (
                  <div key={a.id} style={{ marginTop: '0.75rem', padding: '0.75rem', background: '#fff7ed', borderRadius: '0.5rem', border: '1px solid #fed7aa' }}>
                    <div style={{ fontWeight: '600' }}>{a.title}</div>
                    {a.subject && <div style={{ fontSize: '0.9rem', color: '#374151' }}>{a.subject}</div>}
                    {a.grade && <div style={{ fontSize: '0.9rem', fontWeight: '600', marginTop: '0.25rem' }}>Grade: {a.grade}</div>}
                    {a.feedback && (
                      <div style={{ marginTop: '0.5rem', fontSize: '0.9rem', background: 'white', padding: '0.75rem', borderRadius: '0.4rem', border: '1px solid #fed7aa' }}>
                        <strong>Feedback:</strong> {a.feedback}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      <section>
        <h2 style={{ fontSize: '1.5rem', fontWeight: '600', marginBottom: '1rem', color: '#16a34a' }}>This Week’s Completed</h2>
        {thisWeekCompleted.length === 0 ? (
          <p style={{ color: '#6b7280' }}>No completed work this week.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {thisWeekCompleted.map(a => (
              <div key={a.id} style={{ background: '#dcfce7', border: '2px solid #86efac', borderRadius: '0.75rem', padding: '1.5rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <div style={{ fontWeight: '600', fontSize: '1.25rem' }}>{a.title}</div>
                  {a.grade && <div style={{ fontSize: '1.875rem', fontWeight: 'bold', color: '#15803d' }}>{a.grade}</div>}
                </div>
                {a.subject && <div style={{ fontSize: '1rem', color: '#374151', marginTop: '0.25rem' }}>{a.subject}</div>}
                {a.feedback && (
                  <div style={{ marginTop: '1rem', background: 'white', padding: '1rem', borderRadius: '0.5rem', border: '1px solid #bbf7d0' }}>
                    <strong>Feedback:</strong> {a.feedback}
                  </div>
                )}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: '0.75rem' }}>
                  {getPhotoList(a).map((url, i) => (
                    <img key={i} src={url} alt={`Photo ${i+1}`} style={{ maxWidth: '120px', borderRadius: '0.4rem' }} />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  )
}