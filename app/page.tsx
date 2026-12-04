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
}

export default function Home() {
  const [assignments, setAssignments] = useState<Assignment[]>([])
  const [loading, setLoading] = useState(true)
  const [user, setUser] = useState<any>(null)
  const [uploading, setUploading] = useState<string | null>(null)
  const [successId, setSuccessId] = useState<string | null>(null)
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
      .order('created_at', { ascending: false })

    if (!error && data) setAssignments(data)
    setLoading(false)
  }

  const handleUpload = async (assignmentId: string, file: File) => {
    setUploading(assignmentId)
    setSuccessId(null)
    const fileExt = file.name.split('.').pop()
    const fileName = `${assignmentId}-${Date.now()}.${fileExt}`
    const filePath = `${fileName}`

    const { error: uploadError } = await supabase.storage
      .from('work-uploads')
      .upload(filePath, file)

    if (uploadError) {
      alert('Upload failed: ' + uploadError.message)
      setUploading(null)
      return
    }

    const { data: { publicUrl } } = supabase.storage
      .from('work-uploads')
      .getPublicUrl(filePath)

    await supabase
      .from('assignments')
      .update({ photo_url: publicUrl })
      .eq('id', assignmentId)

    setUploading(null)
    setSuccessId(assignmentId)
    setTimeout(() => setSuccessId(null), 4000)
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

  const overallGrades = assignments
    .filter(a => a.title === 'Overall class grade' && a.subject)
    .map(a => ({ subject: a.subject!, grade: a.grade || '—' }))

  const pending = assignments.filter(a => a.status === 'pending' && a.title !== 'Overall class grade')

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

  if (loading) return <div style={{ padding: '2rem', textAlign: 'center' }}>Loading...</div>
  if (!user) return null

  const thisWeekCompleted = getThisWeekCompleted()

  return (
    <main style={{ maxWidth: '64rem', margin: '0 auto', padding: '1.5rem', background: '#f3f4f6', minHeight: '100vh', position: 'relative' }}>
      {successId && (
        <div style={{
          position: 'fixed',
          top: '20px',
          left: '50%',
          transform: 'translateX(-50%)',
          background: '#16a34a',
          color: 'white',
          padding: '1rem 2rem',
          borderRadius: '9999px',
          fontWeight: 'bold',
          zIndex: 50,
          boxShadow: '0 4px 12px rgba(0,0,0,0.15)'
        }}>
          🎉 Upload successful! Great job!
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem', background: 'white', padding: '1rem', borderRadius: '0.5rem' }}>
        <h1 style={{ fontSize: '1.875rem', fontWeight: 'bold' }}>Hilton’s Progress Portal</h1>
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
        <h2 style={{ fontSize: '1.5rem', fontWeight: '600', marginBottom: '1rem' }}>Overall Class Grades</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: '1rem' }}>
          {overallGrades.map(s => (
            <div key={s.subject} style={{ background: '#eff6ff', border: '2px solid #93c5fd', borderRadius: '1rem', padding: '1.5rem', textAlign: 'center' }}>
              <div style={{ fontSize: '1rem', fontWeight: '500' }}>{s.subject}</div>
              <div style={{ fontSize: '2.5rem', fontWeight: 'bold', color: '#1d4ed8', marginTop: '0.5rem' }}>{s.grade}</div>
              <div style={{ fontSize: '1.5rem', color: '#FFD700', marginTop: '0.5rem' }}>{getStars(s.grade)}</div>
            </div>
          ))}
        </div>
      </section>

      <section style={{ marginBottom: '2.5rem' }}>
        <h2 style={{ fontSize: '1.5rem', fontWeight: '600', marginBottom: '1rem', color: '#ea580c' }}>Pending</h2>
        {pending.length === 0 ? (
          <p style={{ color: '#6b7280' }}>Nothing pending right now.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {pending.map(a => (
              <div key={a.id} style={{ background: '#ffedd5', border: '2px solid #fdba74', borderRadius: '0.75rem', padding: '1.5rem' }}>
                <div style={{ fontWeight: '600', fontSize: '1.25rem' }}>{a.title}</div>
                {a.subject && <div style={{ fontSize: '1rem', color: '#374151', marginTop: '0.25rem' }}>{a.subject}</div>}
                {a.due_date && <div style={{ fontSize: '1rem', color: '#4b5563', marginTop: '0.25rem' }}>Due: {a.due_date}</div>}
                
                {a.photo_url && (
                  <img src={a.photo_url} alt="Submitted work" style={{ maxWidth: '200px', marginTop: '0.75rem', borderRadius: '0.5rem' }} />
                )}

                <div style={{ marginTop: '1rem' }}>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      if (file) handleUpload(a.id, file)
                    }}
                    style={{ display: 'none' }}
                    id={`upload-${a.id}`}
                  />
                  <label
                    htmlFor={`upload-${a.id}`}
                    style={{
                      background: uploading === a.id ? '#9ca3af' : '#ea580c',
                      color: 'white',
                      padding: '0.5rem 1.25rem',
                      borderRadius: '0.5rem',
                      cursor: 'pointer',
                      display: 'inline-block'
                    }}
                  >
                    {uploading === a.id ? 'Uploading...' : 'Upload Work'}
                  </label>
                </div>
              </div>
            ))}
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
                {a.photo_url && (
                  <img src={a.photo_url} alt="Submitted work" style={{ maxWidth: '200px', marginTop: '0.75rem', borderRadius: '0.5rem' }} />
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  )
}