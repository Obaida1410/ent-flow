// =========================================================
// HelpChat.jsx
// Floating "System help" chatbot (bottom corner). It answers questions
// about how to use ENT Flow for the signed-in role. It does not give
// medical advice and does not see patient records.
// Most answers come back instantly from the help articles on the
// server; the AI is only asked for questions the articles do not cover.
// =========================================================
import { useRef, useState, useEffect } from 'react'
import { MessageCircleQuestion, X, Send, Zap } from 'lucide-react'
import { api } from '../services/api.js'

const QUICK = {
  ltr: ['Where are the alerts?', 'How do I book an appointment?', 'How does the treatment plan work?', 'Hearing simulator', 'ENT conferences'],
  rtl: ['كيف أحجز موعد؟', 'المتابعة اليومية', 'تغيير كلمة السر', 'وضع الأطفال', 'قبل العملية', 'تغيير اللغة'],
}

export default function HelpChat({ dir = 'ltr' }) {
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState([{ role: 'assistant', text: dir === 'rtl' ? 'مرحباً! اسألني عن طريقة استخدام النظام.' : 'Hi! Ask me how to do something in ENT Flow.' }])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const end = useRef(null)
  const input = useRef(null)

  useEffect(() => { if (end.current) end.current.scrollIntoView({ block: 'end', behavior: 'smooth' }) }, [messages, open, busy])
  useEffect(() => { if (open && input.current) input.current.focus() }, [open])

  async function ask(question) {
    if (!question || busy) return
    const history = messages.slice(1).slice(-6)
    setMessages((m) => [...m, { role: 'user', text: question }])
    setText('')
    setBusy(true)
    try {
      const reply = await api.post('/help/chat', { question, history })
      setMessages((m) => [...m, { role: 'assistant', text: reply.answer, source: reply.source }])
    } catch (error) {
      setMessages((m) => [...m, { role: 'assistant', text: error.message, error: true }])
    } finally {
      setBusy(false)
    }
  }

  function send(e) {
    e.preventDefault()
    ask(text.trim())
  }

  if (!open) {
    return (
      <button className="help-fab" title="System help" onClick={() => setOpen(true)}>
        <MessageCircleQuestion size={22} />
      </button>
    )
  }

  const quick = QUICK[dir] || QUICK.ltr
  return (
    <div className="help-panel" dir={dir}>
      <div className="help-head">
        <div>
          <b>{dir === 'rtl' ? 'مساعد النظام' : 'System help'}</b>
          <div className="small row center" style={{ gap: 4 }}><Zap size={11} /> {dir === 'rtl' ? 'إجابات فورية' : 'Instant answers'}</div>
        </div>
        <button className="icon-plain" style={{ color: '#fff' }} onClick={() => setOpen(false)}><X size={17} /></button>
      </div>
      <div className="help-body">
        {messages.map((m, i) => (
          <div key={i} className={'bubble ' + m.role + (m.error ? ' error' : '')}>
            {/* The AI may use **bold** markers; show plain text */}
            {m.text.split('\n').filter(Boolean).map((line, j) => <p key={j}>{line.replace(/\*\*/g, '')}</p>)}
            {m.source && <span className="small">{m.source.startsWith('AI') ? 'AI' : m.source}</span>}
          </div>
        ))}
        {busy && <div className="bubble assistant"><span className="typing"><i /><i /><i /></span></div>}
        <div ref={end} />
      </div>
      {messages.length <= 2 && (
        <div className="quick-asks">
          {quick.map((q) => <button key={q} type="button" onClick={() => ask(q)} disabled={busy}>{q}</button>)}
        </div>
      )}
      <form className="help-input" onSubmit={send}>
        <input ref={input} value={text} onChange={(e) => setText(e.target.value)} placeholder={dir === 'rtl' ? 'اكتب سؤالك' : 'Type your question'} />
        <button className="btn small" disabled={busy || !text.trim()}><Send size={14} /></button>
      </form>
    </div>
  )
}
