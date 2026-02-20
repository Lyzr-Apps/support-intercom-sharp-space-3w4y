'use client'

import React, { useState, useEffect, useRef, useCallback } from 'react'
import { callAIAgent, type AIAgentResponse } from '@/lib/aiAgent'
import {
  getDocuments,
  uploadAndTrainDocument,
  deleteDocuments,
  crawlWebsite,
  validateFile,
  type RAGDocument,
} from '@/lib/ragKnowledgeBase'
import {
  IoSend,
  IoAdd,
  IoSettingsSharp,
  IoClose,
  IoTrash,
  IoCloudUpload,
  IoSearch,
  IoGlobe,
  IoDocument,
  IoChatbubbles,
  IoCheckmarkCircle,
  IoAlertCircle,
  IoChevronDown,
  IoEllipsisHorizontal,
  IoArrowDown,
} from 'react-icons/io5'

// ─── Constants ──────────────────────────────────────────────────────────────
const AGENT_ID = '699839514855ba34a5a0eb3b'
const RAG_ID = '6998393f3dc9e9e528256647'
const STORAGE_KEYS = {
  conversations: 'cs_conversations',
  userId: 'cs_user_id',
  agentName: 'cs_agent_name',
}

// ─── Theme ──────────────────────────────────────────────────────────────────
const THEME_VARS: React.CSSProperties & Record<string, string> = {
  '--background': '0 0% 100%',
  '--foreground': '222 47% 11%',
  '--card': '0 0% 98%',
  '--card-foreground': '222 47% 11%',
  '--primary': '222 47% 11%',
  '--primary-foreground': '210 40% 98%',
  '--secondary': '210 40% 96%',
  '--secondary-foreground': '222 47% 11%',
  '--accent': '210 40% 92%',
  '--muted': '210 40% 94%',
  '--muted-foreground': '215 16% 47%',
  '--border': '214 32% 91%',
  '--input': '214 32% 85%',
  '--destructive': '0 84% 60%',
  '--sidebar-background': '210 40% 97%',
  '--sidebar-border': '214 32% 91%',
} as React.CSSProperties

// ─── Interfaces ─────────────────────────────────────────────────────────────
interface Message {
  id: string
  role: 'user' | 'agent'
  content: string
  timestamp: number
  confidence?: string
  needs_escalation?: boolean
  category?: string
}

interface Conversation {
  id: string
  title: string
  lastMessage: string
  timestamp: number
  messages: Message[]
  sessionId: string
}

// ─── Sample Data ────────────────────────────────────────────────────────────
const SAMPLE_CONVERSATIONS: Conversation[] = [
  {
    id: 'sample-1',
    title: 'Billing inquiry',
    lastMessage: 'Your invoice has been sent to the email on file.',
    timestamp: Date.now() - 3600000,
    sessionId: 'sample-session-1',
    messages: [
      { id: 's1m1', role: 'user', content: 'Can you help me with my billing issue? I was charged twice for my subscription.', timestamp: Date.now() - 3660000 },
      { id: 's1m2', role: 'agent', content: 'I understand you were charged twice for your subscription. Let me look into that for you.\n\n**Here is what I found:**\n- Your account shows two charges on the same date\n- The duplicate charge appears to be a processing error\n\nI have initiated a refund for the duplicate charge. You should see it reflected in your account within 3-5 business days.', timestamp: Date.now() - 3600000, confidence: 'high', needs_escalation: false, category: 'billing' },
      { id: 's1m3', role: 'user', content: 'Great, can you also send me an invoice?', timestamp: Date.now() - 3540000 },
      { id: 's1m4', role: 'agent', content: 'Your invoice has been sent to the email on file. Please check your inbox within the next few minutes. If you do not receive it, let me know and I can resend it.', timestamp: Date.now() - 3500000, confidence: 'high', needs_escalation: false, category: 'billing' },
    ],
  },
  {
    id: 'sample-2',
    title: 'Getting started help',
    lastMessage: 'Here is a step-by-step guide to set up your account.',
    timestamp: Date.now() - 7200000,
    sessionId: 'sample-session-2',
    messages: [
      { id: 's2m1', role: 'user', content: 'I just signed up. How do I get started?', timestamp: Date.now() - 7260000 },
      { id: 's2m2', role: 'agent', content: 'Welcome aboard! Here is a step-by-step guide to set up your account:\n\n1. **Complete your profile** - Add your name and preferences\n2. **Connect your tools** - Integrate with your existing workflow\n3. **Invite your team** - Collaborate with team members\n4. **Explore templates** - Start with pre-built configurations\n\nWould you like help with any of these steps?', timestamp: Date.now() - 7200000, confidence: 'high', needs_escalation: false, category: 'onboarding' },
    ],
  },
  {
    id: 'sample-3',
    title: 'Technical issue - API errors',
    lastMessage: 'This requires our engineering team to investigate.',
    timestamp: Date.now() - 86400000,
    sessionId: 'sample-session-3',
    messages: [
      { id: 's3m1', role: 'user', content: 'I am getting 500 errors when calling the API endpoint /v2/data.', timestamp: Date.now() - 86460000 },
      { id: 's3m2', role: 'agent', content: 'I see you are encountering 500 errors on the `/v2/data` endpoint. Let me check the status.\n\n**Diagnosis:**\n- The `/v2/data` endpoint is currently experiencing intermittent failures\n- This appears to be related to a recent deployment\n\nI am escalating this to our engineering team for immediate investigation. You will receive an update within the hour.', timestamp: Date.now() - 86400000, confidence: 'medium', needs_escalation: true, category: 'technical' },
    ],
  },
]

// ─── Helpers ────────────────────────────────────────────────────────────────
function formatInline(text: string): React.ReactNode {
  const parts: React.ReactNode[] = []
  let remaining = text
  let keyIdx = 0

  while (remaining.length > 0) {
    const linkMatch = remaining.match(/\[([^\]]+)\]\(([^)]+)\)/)
    const boldMatch = remaining.match(/\*\*(.+?)\*\*/)
    const codeMatch = remaining.match(/`([^`]+)`/)

    const matches = [
      linkMatch ? { type: 'link', match: linkMatch, index: linkMatch.index ?? Infinity } : null,
      boldMatch ? { type: 'bold', match: boldMatch, index: boldMatch.index ?? Infinity } : null,
      codeMatch ? { type: 'code', match: codeMatch, index: codeMatch.index ?? Infinity } : null,
    ].filter(Boolean) as { type: string; match: RegExpMatchArray; index: number }[]

    if (matches.length === 0) {
      parts.push(remaining)
      break
    }

    matches.sort((a, b) => a.index - b.index)
    const earliest = matches[0]

    if (earliest.index > 0) {
      parts.push(remaining.slice(0, earliest.index))
    }

    if (earliest.type === 'bold') {
      parts.push(<strong key={`b${keyIdx++}`} className="font-semibold">{earliest.match[1]}</strong>)
    } else if (earliest.type === 'link') {
      parts.push(
        <a key={`l${keyIdx++}`} href={earliest.match[2]} target="_blank" rel="noopener noreferrer" className="underline hover:opacity-80">{earliest.match[1]}</a>
      )
    } else if (earliest.type === 'code') {
      parts.push(
        <code key={`c${keyIdx++}`} className="px-1 py-0.5 rounded text-xs" style={{ background: 'hsl(var(--accent))' }}>{earliest.match[1]}</code>
      )
    }

    remaining = remaining.slice(earliest.index + earliest.match[0].length)
  }

  return parts.length === 1 && typeof parts[0] === 'string' ? parts[0] : <>{parts}</>
}

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-1.5">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### '))
          return <h4 key={i} className="font-semibold text-sm mt-3 mb-1">{line.slice(4)}</h4>
        if (line.startsWith('## '))
          return <h3 key={i} className="font-semibold text-base mt-3 mb-1">{line.slice(3)}</h3>
        if (line.startsWith('# '))
          return <h2 key={i} className="font-bold text-lg mt-4 mb-2">{line.slice(2)}</h2>
        if (line.startsWith('- ') || line.startsWith('* '))
          return <li key={i} className="ml-4 list-disc text-sm leading-relaxed">{formatInline(line.slice(2))}</li>
        if (/^\d+\.\s/.test(line))
          return <li key={i} className="ml-4 list-decimal text-sm leading-relaxed">{formatInline(line.replace(/^\d+\.\s/, ''))}</li>
        if (!line.trim()) return <div key={i} className="h-1" />
        return <p key={i} className="text-sm leading-relaxed">{formatInline(line)}</p>
      })}
    </div>
  )
}

function getRelativeTime(timestamp: number): string {
  const diff = Date.now() - timestamp
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return 'Just now'
  if (mins < 60) return `${mins}m ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days}d ago`
  return new Date(timestamp).toLocaleDateString()
}

function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 9)
}

// ─── ErrorBoundary ──────────────────────────────────────────────────────────
class InlineErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center" style={{ background: 'hsl(0 0% 100%)', color: 'hsl(222 47% 11%)' }}>
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-semibold mb-2">Something went wrong</h2>
            <p className="mb-4 text-sm" style={{ color: 'hsl(215 16% 47%)' }}>{this.state.error}</p>
            <button
              onClick={() => this.setState({ hasError: false, error: '' })}
              className="px-4 py-2 rounded-md text-sm font-medium"
              style={{ background: 'hsl(222 47% 11%)', color: 'hsl(210 40% 98%)' }}
            >
              Try again
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// ─── Sub-Components ─────────────────────────────────────────────────────────

function TypingIndicator() {
  return (
    <div className="flex items-end gap-2.5 mb-4 px-5">
      <div
        className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0"
        style={{ background: 'hsl(var(--primary))', color: 'hsl(var(--primary-foreground))' }}
      >
        SA
      </div>
      <div
        className="px-4 py-3 rounded-2xl rounded-bl-md max-w-xs"
        style={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))' }}
      >
        <div className="flex gap-1.5 items-center h-5">
          <span className="w-2 h-2 rounded-full animate-bounce" style={{ background: 'hsl(var(--muted-foreground))', animationDelay: '0ms' }} />
          <span className="w-2 h-2 rounded-full animate-bounce" style={{ background: 'hsl(var(--muted-foreground))', animationDelay: '150ms' }} />
          <span className="w-2 h-2 rounded-full animate-bounce" style={{ background: 'hsl(var(--muted-foreground))', animationDelay: '300ms' }} />
        </div>
      </div>
    </div>
  )
}

function QuickReplyChips({ onSelect }: { onSelect: (text: string) => void }) {
  const chips = ['Billing', 'Getting Started', 'Technical Issue']
  return (
    <div className="flex flex-wrap gap-2 mt-3">
      {chips.map((chip) => (
        <button
          key={chip}
          onClick={() => onSelect(chip)}
          className="px-4 py-2 rounded-full text-sm font-medium transition-all duration-200 hover:scale-105 cursor-pointer"
          style={{
            background: 'hsl(var(--secondary))',
            color: 'hsl(var(--secondary-foreground))',
            border: '1px solid hsl(var(--border))',
          }}
        >
          {chip}
        </button>
      ))}
    </div>
  )
}

function WelcomeMessage({ agentDisplayName, onQuickReply }: { agentDisplayName: string; onQuickReply: (text: string) => void }) {
  return (
    <div className="flex flex-col items-center justify-center h-full px-6 py-12">
      <div
        className="w-16 h-16 rounded-full flex items-center justify-center text-xl font-bold mb-4"
        style={{ background: 'hsl(var(--primary))', color: 'hsl(var(--primary-foreground))' }}
      >
        SA
      </div>
      <h2 className="text-xl font-semibold mb-2" style={{ color: 'hsl(var(--foreground))' }}>
        Hi there! How can we help?
      </h2>
      <p className="text-sm text-center max-w-sm mb-6" style={{ color: 'hsl(var(--muted-foreground))', lineHeight: '1.55' }}>
        {agentDisplayName} is here to assist you. Ask a question or pick a topic below to get started.
      </p>
      <QuickReplyChips onSelect={onQuickReply} />
    </div>
  )
}

function MessageBubble({ message }: { message: Message }) {
  const isUser = message.role === 'user'
  return (
    <div className={`flex items-end gap-2.5 mb-4 px-5 ${isUser ? 'flex-row-reverse' : ''}`}>
      {!isUser && (
        <div
          className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0"
          style={{ background: 'hsl(var(--primary))', color: 'hsl(var(--primary-foreground))' }}
        >
          SA
        </div>
      )}
      <div className={`max-w-[75%] flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
        <div
          className={`px-4 py-3 text-sm ${isUser ? 'rounded-2xl rounded-br-md' : 'rounded-2xl rounded-bl-md'}`}
          style={{
            background: isUser ? 'hsl(var(--primary))' : 'hsl(var(--card))',
            color: isUser ? 'hsl(var(--primary-foreground))' : 'hsl(var(--card-foreground))',
            border: isUser ? 'none' : '1px solid hsl(var(--border))',
            lineHeight: '1.55',
            letterSpacing: '-0.01em',
          }}
        >
          {isUser ? <p className="whitespace-pre-wrap">{message.content}</p> : renderMarkdown(message.content)}
        </div>
        <div className="flex items-center gap-2 mt-1 px-1 flex-wrap">
          <span className="text-xs" style={{ color: 'hsl(var(--muted-foreground))' }}>
            {getRelativeTime(message.timestamp)}
          </span>
          {!isUser && message.needs_escalation && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium" style={{ background: 'hsl(0 84% 60% / 0.1)', color: 'hsl(0 84% 50%)' }}>
              <IoAlertCircle className="w-3 h-3" />
              Escalated
            </span>
          )}
          {!isUser && message.confidence === 'low' && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium" style={{ background: 'hsl(40 100% 50% / 0.12)', color: 'hsl(40 100% 35%)' }}>
              Low confidence
            </span>
          )}
          {!isUser && message.confidence === 'high' && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium" style={{ background: 'hsl(142 71% 45% / 0.1)', color: 'hsl(142 71% 35%)' }}>
              <IoCheckmarkCircle className="w-3 h-3" />
              High confidence
            </span>
          )}
          {!isUser && message.category && (
            <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: 'hsl(var(--accent))', color: 'hsl(var(--muted-foreground))' }}>
              {message.category}
            </span>
          )}
        </div>
      </div>
    </div>
  )
}

function KBModal({
  isOpen,
  onClose,
  agentDisplayName,
  setAgentDisplayName,
}: {
  isOpen: boolean
  onClose: () => void
  agentDisplayName: string
  setAgentDisplayName: (name: string) => void
}) {
  const [docs, setDocs] = useState<RAGDocument[]>([])
  const [loading, setLoading] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [crawling, setCrawling] = useState(false)
  const [statusMsg, setStatusMsg] = useState('')
  const [crawlUrl, setCrawlUrl] = useState('')
  const fileInputRef = useRef<HTMLInputElement>(null)

  const loadDocs = useCallback(async () => {
    setLoading(true)
    const result = await getDocuments(RAG_ID)
    if (result.success && Array.isArray(result.documents)) {
      setDocs(result.documents)
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    if (isOpen) {
      loadDocs()
      setStatusMsg('')
    }
  }, [isOpen, loadDocs])

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const validation = validateFile(file)
    if (!validation.valid) {
      setStatusMsg(validation.error || 'Invalid file type')
      return
    }
    setUploading(true)
    setStatusMsg('Uploading and training...')
    const result = await uploadAndTrainDocument(RAG_ID, file)
    if (result.success) {
      setStatusMsg('Document uploaded successfully!')
      await loadDocs()
    } else {
      setStatusMsg(result.error || 'Upload failed')
    }
    setUploading(false)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const handleDelete = async (fileName: string) => {
    setLoading(true)
    setStatusMsg('Deleting document...')
    const result = await deleteDocuments(RAG_ID, [fileName])
    if (result.success) {
      setStatusMsg('Document deleted')
      setDocs((prev) => prev.filter((d) => d.fileName !== fileName))
    } else {
      setStatusMsg(result.error || 'Delete failed')
    }
    setLoading(false)
  }

  const handleCrawl = async () => {
    if (!crawlUrl.trim()) return
    setCrawling(true)
    setStatusMsg('Crawling website...')
    const result = await crawlWebsite(RAG_ID, crawlUrl.trim())
    if (result.success) {
      setStatusMsg('Website crawled successfully!')
      setCrawlUrl('')
      await loadDocs()
    } else {
      setStatusMsg(result.error || 'Crawl failed')
    }
    setCrawling(false)
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ background: 'rgba(0,0,0,0.4)', backdropFilter: 'blur(4px)' }}>
      <div
        className="w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-2xl shadow-2xl p-6 mx-4"
        style={{ background: 'hsl(var(--background))', border: '1px solid hsl(var(--border))' }}
      >
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-semibold" style={{ color: 'hsl(var(--foreground))' }}>Settings & Knowledge Base</h2>
          <button onClick={onClose} className="p-2 rounded-lg transition-colors hover:bg-black/5 cursor-pointer">
            <IoClose className="w-5 h-5" style={{ color: 'hsl(var(--muted-foreground))' }} />
          </button>
        </div>

        {/* Agent Name */}
        <div className="mb-6">
          <label className="block text-sm font-medium mb-2" style={{ color: 'hsl(var(--foreground))' }}>Agent Display Name</label>
          <input
            type="text"
            value={agentDisplayName}
            onChange={(e) => {
              setAgentDisplayName(e.target.value)
              try { localStorage.setItem(STORAGE_KEYS.agentName, e.target.value) } catch {}
            }}
            className="w-full px-3 py-2 rounded-lg text-sm outline-none transition-colors"
            style={{ background: 'hsl(var(--secondary))', border: '1px solid hsl(var(--border))', color: 'hsl(var(--foreground))' }}
          />
        </div>

        {/* Upload */}
        <div className="mb-6">
          <label className="block text-sm font-medium mb-2" style={{ color: 'hsl(var(--foreground))' }}>Upload Document</label>
          <div
            className="border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-colors hover:bg-black/[0.02]"
            style={{ borderColor: 'hsl(var(--border))' }}
            onClick={() => fileInputRef.current?.click()}
          >
            <IoCloudUpload className="w-8 h-8 mx-auto mb-2" style={{ color: 'hsl(var(--muted-foreground))' }} />
            <p className="text-sm font-medium" style={{ color: 'hsl(var(--foreground))' }}>
              {uploading ? 'Uploading...' : 'Click to upload PDF, DOCX, or TXT'}
            </p>
            <p className="text-xs mt-1" style={{ color: 'hsl(var(--muted-foreground))' }}>Supported: .pdf, .docx, .txt</p>
            <input ref={fileInputRef} type="file" accept=".pdf,.docx,.txt" className="hidden" onChange={handleUpload} />
          </div>
        </div>

        {/* Crawl URL */}
        <div className="mb-6">
          <label className="block text-sm font-medium mb-2" style={{ color: 'hsl(var(--foreground))' }}>Crawl Website</label>
          <div className="flex gap-2">
            <div className="flex-1 flex items-center rounded-lg overflow-hidden" style={{ background: 'hsl(var(--secondary))', border: '1px solid hsl(var(--border))' }}>
              <IoGlobe className="w-4 h-4 ml-3 flex-shrink-0" style={{ color: 'hsl(var(--muted-foreground))' }} />
              <input
                type="url"
                value={crawlUrl}
                onChange={(e) => setCrawlUrl(e.target.value)}
                placeholder="https://example.com"
                className="flex-1 px-2 py-2 text-sm outline-none bg-transparent"
                style={{ color: 'hsl(var(--foreground))' }}
              />
            </div>
            <button
              onClick={handleCrawl}
              disabled={crawling || !crawlUrl.trim()}
              className="px-4 py-2 rounded-lg text-sm font-medium transition-colors disabled:opacity-50 cursor-pointer"
              style={{ background: 'hsl(var(--primary))', color: 'hsl(var(--primary-foreground))' }}
            >
              {crawling ? 'Crawling...' : 'Crawl'}
            </button>
          </div>
        </div>

        {/* Status message */}
        {statusMsg && (
          <div className="mb-4 px-3 py-2 rounded-lg text-sm flex items-center justify-between" style={{ background: 'hsl(var(--accent))', color: 'hsl(var(--foreground))' }}>
            <span>{statusMsg}</span>
            <button onClick={() => setStatusMsg('')} className="ml-2 p-1 hover:bg-black/5 rounded cursor-pointer">
              <IoClose className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Documents table */}
        <div>
          <h3 className="text-sm font-medium mb-3" style={{ color: 'hsl(var(--foreground))' }}>Knowledge Base Documents</h3>
          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-12 rounded-lg animate-pulse" style={{ background: 'hsl(var(--muted))' }} />
              ))}
            </div>
          ) : docs.length === 0 ? (
            <div className="text-center py-8">
              <IoDocument className="w-10 h-10 mx-auto mb-2" style={{ color: 'hsl(var(--muted-foreground))' }} />
              <p className="text-sm" style={{ color: 'hsl(var(--muted-foreground))' }}>No documents yet. Upload a file or crawl a website to get started.</p>
            </div>
          ) : (
            <div className="border rounded-xl overflow-hidden" style={{ borderColor: 'hsl(var(--border))' }}>
              <table className="w-full text-sm">
                <thead>
                  <tr style={{ background: 'hsl(var(--secondary))' }}>
                    <th className="text-left px-4 py-2.5 font-medium" style={{ color: 'hsl(var(--muted-foreground))' }}>File Name</th>
                    <th className="text-left px-4 py-2.5 font-medium" style={{ color: 'hsl(var(--muted-foreground))' }}>Type</th>
                    <th className="text-left px-4 py-2.5 font-medium" style={{ color: 'hsl(var(--muted-foreground))' }}>Status</th>
                    <th className="text-right px-4 py-2.5 font-medium" style={{ color: 'hsl(var(--muted-foreground))' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {docs.map((doc, idx) => (
                    <tr key={doc.id ?? idx} style={{ borderTop: '1px solid hsl(var(--border))' }}>
                      <td className="px-4 py-3 font-medium" style={{ color: 'hsl(var(--foreground))' }}>{doc.fileName}</td>
                      <td className="px-4 py-3" style={{ color: 'hsl(var(--muted-foreground))' }}>{doc.fileType?.toUpperCase?.() ?? '---'}</td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium" style={{
                          background: doc.status === 'active' ? 'hsl(142 71% 45% / 0.1)' : doc.status === 'processing' ? 'hsl(40 100% 50% / 0.1)' : 'hsl(0 84% 60% / 0.1)',
                          color: doc.status === 'active' ? 'hsl(142 71% 35%)' : doc.status === 'processing' ? 'hsl(40 100% 35%)' : 'hsl(0 84% 50%)',
                        }}>
                          {doc.status === 'active' && <IoCheckmarkCircle className="w-3 h-3" />}
                          {doc.status ?? 'unknown'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          onClick={() => handleDelete(doc.fileName)}
                          className="p-1.5 rounded-lg transition-colors hover:bg-red-50 cursor-pointer"
                          style={{ color: 'hsl(0 84% 60%)' }}
                        >
                          <IoTrash className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ─── Main Page ──────────────────────────────────────────────────────────────
export default function Page() {
  // ── State ─────────────────────────────────────────────────────────────
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [activeConvoId, setActiveConvoId] = useState<string | null>(null)
  const [inputValue, setInputValue] = useState('')
  const [sending, setSending] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [agentDisplayName, setAgentDisplayName] = useState('Support Assistant')
  const [userId, setUserId] = useState('')
  const [sampleMode, setSampleMode] = useState(false)
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)
  const [showScrollBtn, setShowScrollBtn] = useState(false)
  const [mounted, setMounted] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(true)

  const messagesEndRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const scrollContainerRef = useRef<HTMLDivElement>(null)

  // ── Init from localStorage ────────────────────────────────────────────
  useEffect(() => {
    setMounted(true)
    try {
      let uid = localStorage.getItem(STORAGE_KEYS.userId)
      if (!uid) {
        uid = generateId()
        localStorage.setItem(STORAGE_KEYS.userId, uid)
      }
      setUserId(uid)

      const savedName = localStorage.getItem(STORAGE_KEYS.agentName)
      if (savedName) setAgentDisplayName(savedName)

      const savedConvos = localStorage.getItem(STORAGE_KEYS.conversations)
      if (savedConvos) {
        const parsed = JSON.parse(savedConvos)
        if (Array.isArray(parsed) && parsed.length > 0) {
          setConversations(parsed)
          setActiveConvoId(parsed[0].id)
        }
      }
    } catch {}
  }, [])

  // ── Save conversations to localStorage ────────────────────────────────
  useEffect(() => {
    if (!mounted) return
    if (!sampleMode) {
      try {
        localStorage.setItem(STORAGE_KEYS.conversations, JSON.stringify(conversations))
      } catch {}
    }
  }, [conversations, mounted, sampleMode])

  // ── Scroll management ─────────────────────────────────────────────────
  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [])

  const displayConversations = sampleMode ? SAMPLE_CONVERSATIONS : conversations
  const activeConvo = displayConversations.find((c) => c.id === activeConvoId) ?? null
  const activeMessages = activeConvo?.messages ?? []

  useEffect(() => {
    scrollToBottom()
  }, [activeMessages.length, activeConvoId, scrollToBottom, sending])

  const handleScroll = useCallback(() => {
    const container = scrollContainerRef.current
    if (!container) return
    const distFromBottom = container.scrollHeight - container.scrollTop - container.clientHeight
    setShowScrollBtn(distFromBottom > 100)
  }, [])

  const filteredConversations = displayConversations.filter((c) => {
    if (!searchQuery.trim()) return true
    const q = searchQuery.toLowerCase()
    return c.title.toLowerCase().includes(q) || c.lastMessage.toLowerCase().includes(q)
  })

  // ── Actions ───────────────────────────────────────────────────────────
  const createNewConversation = useCallback(() => {
    const newConvo: Conversation = {
      id: generateId(),
      title: 'New conversation',
      lastMessage: '',
      timestamp: Date.now(),
      messages: [],
      sessionId: generateId(),
    }
    setConversations((prev) => [newConvo, ...prev])
    setActiveConvoId(newConvo.id)
    setInputValue('')
    setErrorMsg('')
  }, [])

  const sendMessage = useCallback(
    async (text?: string) => {
      const msgText = (text ?? inputValue).trim()
      if (!msgText || sending) return

      let convoId = activeConvoId
      let currentSessionId = activeConvo?.sessionId ?? generateId()

      // If sample mode or no active convo, create new
      if (!convoId || sampleMode) {
        const newConvo: Conversation = {
          id: generateId(),
          title: msgText.length > 40 ? msgText.slice(0, 40) + '...' : msgText,
          lastMessage: '',
          timestamp: Date.now(),
          messages: [],
          sessionId: generateId(),
        }
        if (sampleMode) {
          setSampleMode(false)
        }
        setConversations((prev) => [newConvo, ...prev])
        convoId = newConvo.id
        currentSessionId = newConvo.sessionId
        setActiveConvoId(convoId)
      }

      const userMsg: Message = {
        id: generateId(),
        role: 'user',
        content: msgText,
        timestamp: Date.now(),
      }

      const capturedConvoId = convoId

      setConversations((prev) =>
        prev.map((c) => {
          if (c.id !== capturedConvoId) return c
          const title = c.messages.length === 0 ? (msgText.length > 40 ? msgText.slice(0, 40) + '...' : msgText) : c.title
          return {
            ...c,
            title,
            lastMessage: msgText,
            timestamp: Date.now(),
            messages: [...c.messages, userMsg],
          }
        })
      )
      setInputValue('')
      setErrorMsg('')
      setSending(true)
      setActiveAgentId(AGENT_ID)

      try {
        const result = await callAIAgent(msgText, AGENT_ID, {
          user_id: userId,
          session_id: currentSessionId,
        })

        if (result.success) {
          const agentData = result?.response?.result
          const responseText = agentData?.response ?? result?.response?.message ?? 'I received your message but could not generate a response.'
          const confidence = agentData?.confidence ?? 'medium'
          const needsEscalation = agentData?.needs_escalation ?? false
          const category = agentData?.category ?? ''

          const agentMsg: Message = {
            id: generateId(),
            role: 'agent',
            content: responseText,
            timestamp: Date.now(),
            confidence,
            needs_escalation: needsEscalation,
            category,
          }

          setConversations((prev) =>
            prev.map((c) => {
              if (c.id !== capturedConvoId) return c
              const preview = responseText.length > 60 ? responseText.slice(0, 60) + '...' : responseText
              return {
                ...c,
                lastMessage: preview,
                timestamp: Date.now(),
                messages: [...c.messages, agentMsg],
              }
            })
          )
        } else {
          setErrorMsg(result.error || 'Failed to get a response. Please try again.')
        }
      } catch {
        setErrorMsg('Network error. Please check your connection and try again.')
      } finally {
        setSending(false)
        setActiveAgentId(null)
      }
    },
    [inputValue, sending, activeConvoId, sampleMode, userId, activeConvo?.sessionId]
  )

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      sendMessage()
    }
  }

  // Auto-resize textarea
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
      textareaRef.current.style.height = Math.min(textareaRef.current.scrollHeight, 120) + 'px'
    }
  }, [inputValue])

  const deleteConversation = useCallback(
    (convoId: string) => {
      setConversations((prev) => {
        const remaining = prev.filter((c) => c.id !== convoId)
        if (activeConvoId === convoId) {
          setActiveConvoId(remaining.length > 0 ? remaining[0].id : null)
        }
        return remaining
      })
    },
    [activeConvoId]
  )

  if (!mounted) {
    return (
      <InlineErrorBoundary>
        <div style={THEME_VARS} className="min-h-screen flex items-center justify-center" />
      </InlineErrorBoundary>
    )
  }

  return (
    <InlineErrorBoundary>
      <div
        style={{
          ...THEME_VARS,
          background: 'linear-gradient(135deg, hsl(210 20% 97%) 0%, hsl(220 25% 95%) 35%, hsl(200 20% 96%) 70%, hsl(230 15% 97%) 100%)',
          letterSpacing: '-0.01em',
          lineHeight: '1.55',
        }}
        className="h-screen flex font-sans overflow-hidden"
      >
        {/* ── Sidebar ─────────────────────────────────────────────────────── */}
        <div
          className={`flex-shrink-0 flex flex-col h-full transition-all duration-300 ${sidebarOpen ? 'w-80' : 'w-0'}`}
          style={{
            background: 'hsl(var(--sidebar-background) / 0.85)',
            borderRight: sidebarOpen ? '1px solid hsl(var(--sidebar-border))' : 'none',
            backdropFilter: 'blur(16px)',
            overflow: sidebarOpen ? 'visible' : 'hidden',
          }}
        >
          {/* Sidebar header */}
          <div className="p-4 flex items-center justify-between flex-shrink-0" style={{ borderBottom: '1px solid hsl(var(--sidebar-border))' }}>
            <div className="flex items-center gap-2.5">
              <IoChatbubbles className="w-5 h-5" style={{ color: 'hsl(var(--primary))' }} />
              <span className="font-semibold text-base" style={{ color: 'hsl(var(--foreground))' }}>Conversations</span>
            </div>
            <button
              onClick={createNewConversation}
              disabled={sampleMode}
              className="p-2 rounded-lg transition-colors hover:bg-black/5 disabled:opacity-40 cursor-pointer"
              style={{ color: 'hsl(var(--primary))' }}
              title="New conversation"
            >
              <IoAdd className="w-5 h-5" />
            </button>
          </div>

          {/* Sample toggle */}
          <div className="px-4 py-3 flex items-center justify-between flex-shrink-0" style={{ borderBottom: '1px solid hsl(var(--sidebar-border))' }}>
            <span className="text-xs font-medium" style={{ color: 'hsl(var(--muted-foreground))' }}>Sample Data</span>
            <button
              onClick={() => {
                const newMode = !sampleMode
                setSampleMode(newMode)
                if (newMode) {
                  setActiveConvoId(SAMPLE_CONVERSATIONS[0]?.id ?? null)
                } else {
                  setActiveConvoId(conversations.length > 0 ? conversations[0].id : null)
                }
              }}
              className="relative w-10 h-5 rounded-full transition-colors cursor-pointer flex-shrink-0"
              style={{ background: sampleMode ? 'hsl(var(--primary))' : 'hsl(var(--input))' }}
            >
              <span
                className="absolute top-0.5 w-4 h-4 rounded-full transition-all duration-200 shadow-sm"
                style={{
                  left: sampleMode ? '22px' : '2px',
                  background: 'white',
                }}
              />
            </button>
          </div>

          {/* Search */}
          <div className="px-4 py-3 flex-shrink-0">
            <div
              className="flex items-center rounded-lg px-3 py-2"
              style={{ background: 'hsl(var(--secondary))', border: '1px solid hsl(var(--border))' }}
            >
              <IoSearch className="w-4 h-4 flex-shrink-0" style={{ color: 'hsl(var(--muted-foreground))' }} />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search conversations..."
                className="flex-1 ml-2 text-sm outline-none bg-transparent"
                style={{ color: 'hsl(var(--foreground))' }}
              />
            </div>
          </div>

          {/* Conversation list */}
          <div className="flex-1 overflow-y-auto px-2 pb-2">
            {filteredConversations.length === 0 ? (
              <div className="text-center py-8 px-4">
                <p className="text-sm" style={{ color: 'hsl(var(--muted-foreground))' }}>
                  {searchQuery ? 'No matching conversations' : 'No conversations yet'}
                </p>
                {!searchQuery && !sampleMode && (
                  <button
                    onClick={createNewConversation}
                    className="mt-3 text-sm font-medium underline cursor-pointer"
                    style={{ color: 'hsl(var(--primary))' }}
                  >
                    Start a new conversation
                  </button>
                )}
              </div>
            ) : (
              filteredConversations.map((convo) => {
                const isActive = convo.id === activeConvoId
                return (
                  <div
                    key={convo.id}
                    className="group relative rounded-xl px-3 py-3 mb-1 cursor-pointer transition-all duration-150"
                    style={{
                      background: isActive ? 'hsl(var(--accent))' : 'transparent',
                    }}
                    onClick={() => {
                      setActiveConvoId(convo.id)
                      setErrorMsg('')
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate" style={{ color: 'hsl(var(--foreground))' }}>
                          {convo.title || 'New conversation'}
                        </p>
                        <p className="text-xs mt-0.5 truncate" style={{ color: 'hsl(var(--muted-foreground))' }}>
                          {convo.lastMessage || 'No messages yet'}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 flex-shrink-0">
                        <span className="text-xs whitespace-nowrap" style={{ color: 'hsl(var(--muted-foreground))' }}>
                          {getRelativeTime(convo.timestamp)}
                        </span>
                        {!sampleMode && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation()
                              deleteConversation(convo.id)
                            }}
                            className="p-1 rounded opacity-0 group-hover:opacity-100 transition-opacity hover:bg-red-50 cursor-pointer"
                            style={{ color: 'hsl(0 84% 60%)' }}
                          >
                            <IoTrash className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })
            )}
          </div>

          {/* Agent status footer */}
          <div className="px-4 py-3 flex-shrink-0" style={{ borderTop: '1px solid hsl(var(--sidebar-border))' }}>
            <div className="flex items-center gap-2.5">
              <div className="relative flex-shrink-0">
                <div
                  className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold"
                  style={{ background: 'hsl(var(--primary))', color: 'hsl(var(--primary-foreground))' }}
                >
                  SA
                </div>
                <span
                  className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2"
                  style={{
                    background: activeAgentId ? 'hsl(40 100% 50%)' : 'hsl(142 71% 45%)',
                    borderColor: 'hsl(var(--sidebar-background))',
                  }}
                />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium truncate" style={{ color: 'hsl(var(--foreground))' }}>Customer Support Agent</p>
                <p className="text-xs truncate" style={{ color: 'hsl(var(--muted-foreground))' }}>
                  {activeAgentId ? 'Processing...' : 'Online'} &middot; ID: {AGENT_ID.slice(0, 8)}...
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* ── Main Chat Panel ─────────────────────────────────────────────── */}
        <div className="flex-1 flex flex-col h-full min-w-0">
          {/* Chat header */}
          <div
            className="flex items-center justify-between px-5 py-3 flex-shrink-0"
            style={{
              background: 'hsl(var(--background) / 0.85)',
              borderBottom: '1px solid hsl(var(--border))',
              backdropFilter: 'blur(16px)',
            }}
          >
            <div className="flex items-center gap-3">
              {!sidebarOpen && (
                <button
                  onClick={() => setSidebarOpen(true)}
                  className="p-2 rounded-lg transition-colors hover:bg-black/5 mr-1 cursor-pointer"
                >
                  <IoChatbubbles className="w-5 h-5" style={{ color: 'hsl(var(--primary))' }} />
                </button>
              )}
              {sidebarOpen && (
                <button
                  onClick={() => setSidebarOpen(false)}
                  className="p-2 rounded-lg transition-colors hover:bg-black/5 cursor-pointer lg:hidden"
                >
                  <IoChevronDown className="w-4 h-4 -rotate-90" style={{ color: 'hsl(var(--muted-foreground))' }} />
                </button>
              )}
              <div className="relative">
                <div
                  className="w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold"
                  style={{ background: 'hsl(var(--primary))', color: 'hsl(var(--primary-foreground))' }}
                >
                  SA
                </div>
                <span
                  className="absolute bottom-0 right-0 w-3 h-3 rounded-full border-2"
                  style={{ background: 'hsl(142 71% 45%)', borderColor: 'hsl(var(--background))' }}
                />
              </div>
              <div>
                <h1 className="text-sm font-semibold" style={{ color: 'hsl(var(--foreground))' }}>{agentDisplayName}</h1>
                <p className="text-xs" style={{ color: 'hsl(var(--muted-foreground))' }}>
                  {activeAgentId ? 'Typing...' : 'Active now'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setSettingsOpen(true)}
                className="p-2.5 rounded-lg transition-colors hover:bg-black/5 cursor-pointer"
                title="Settings & Knowledge Base"
              >
                <IoSettingsSharp className="w-5 h-5" style={{ color: 'hsl(var(--muted-foreground))' }} />
              </button>
            </div>
          </div>

          {/* Error banner */}
          {errorMsg && (
            <div
              className="px-5 py-2.5 flex items-center justify-between flex-shrink-0"
              style={{ background: 'hsl(0 84% 60% / 0.08)', borderBottom: '1px solid hsl(0 84% 60% / 0.15)' }}
            >
              <div className="flex items-center gap-2 min-w-0">
                <IoAlertCircle className="w-4 h-4 flex-shrink-0" style={{ color: 'hsl(0 84% 60%)' }} />
                <span className="text-sm truncate" style={{ color: 'hsl(0 84% 50%)' }}>{errorMsg}</span>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0 ml-3">
                <button
                  onClick={() => sendMessage()}
                  className="text-xs font-medium px-2 py-1 rounded cursor-pointer"
                  style={{ background: 'hsl(0 84% 60% / 0.1)', color: 'hsl(0 84% 50%)' }}
                >
                  Retry
                </button>
                <button
                  onClick={() => setErrorMsg('')}
                  className="text-xs underline font-medium cursor-pointer"
                  style={{ color: 'hsl(0 84% 50%)' }}
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}

          {/* Messages area */}
          <div
            ref={scrollContainerRef}
            onScroll={handleScroll}
            className="flex-1 overflow-y-auto relative"
          >
            {!activeConvo || activeMessages.length === 0 ? (
              <WelcomeMessage agentDisplayName={agentDisplayName} onQuickReply={(text) => sendMessage(text)} />
            ) : (
              <div className="py-5">
                {activeMessages.map((msg) => (
                  <MessageBubble key={msg.id} message={msg} />
                ))}
                {sending && <TypingIndicator />}
                <div ref={messagesEndRef} />
              </div>
            )}
          </div>

          {/* Scroll to bottom btn */}
          {showScrollBtn && (
            <div className="relative">
              <button
                onClick={scrollToBottom}
                className="absolute -top-12 left-1/2 -translate-x-1/2 p-2 rounded-full shadow-lg transition-all hover:scale-110 cursor-pointer z-10"
                style={{ background: 'hsl(var(--background))', border: '1px solid hsl(var(--border))' }}
              >
                <IoArrowDown className="w-4 h-4" style={{ color: 'hsl(var(--muted-foreground))' }} />
              </button>
            </div>
          )}

          {/* Input area */}
          <div
            className="px-5 py-4 flex-shrink-0"
            style={{
              background: 'hsl(var(--background) / 0.85)',
              borderTop: '1px solid hsl(var(--border))',
              backdropFilter: 'blur(16px)',
            }}
          >
            <div
              className="flex items-end gap-2 rounded-2xl px-4 py-2.5"
              style={{ background: 'hsl(var(--secondary))', border: '1px solid hsl(var(--border))' }}
            >
              <textarea
                ref={textareaRef}
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Type your message..."
                disabled={sending}
                rows={1}
                className="flex-1 resize-none outline-none text-sm bg-transparent py-1"
                style={{
                  color: 'hsl(var(--foreground))',
                  maxHeight: '120px',
                  lineHeight: '1.5',
                }}
              />
              <button
                onClick={() => sendMessage()}
                disabled={sending || !inputValue.trim()}
                className="p-2 rounded-xl transition-all disabled:opacity-40 cursor-pointer flex-shrink-0"
                style={{
                  background: inputValue.trim() && !sending ? 'hsl(var(--primary))' : 'transparent',
                  color: inputValue.trim() && !sending ? 'hsl(var(--primary-foreground))' : 'hsl(var(--muted-foreground))',
                }}
              >
                {sending ? (
                  <IoEllipsisHorizontal className="w-4 h-4 animate-pulse" />
                ) : (
                  <IoSend className="w-4 h-4" />
                )}
              </button>
            </div>
            <p className="text-center mt-2 text-xs" style={{ color: 'hsl(var(--muted-foreground))' }}>
              Powered by Customer Support Agent &middot; Press Enter to send, Shift+Enter for new line
            </p>
          </div>
        </div>

        {/* ── Settings Modal ──────────────────────────────────────────────── */}
        <KBModal
          isOpen={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          agentDisplayName={agentDisplayName}
          setAgentDisplayName={setAgentDisplayName}
        />
      </div>
    </InlineErrorBoundary>
  )
}
