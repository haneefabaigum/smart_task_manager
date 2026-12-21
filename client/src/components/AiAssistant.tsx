import React, { useState, useEffect } from 'react';
import { toast } from 'react-hot-toast';
import { api } from '../services/api';

interface ChatMessage {
  id?: number;
  role: 'user' | 'assistant';
  content: string;
}

interface MemoryItem {
  id: number;
  content: string;
  category: string;
}

interface AiAssistantProps {
  isAuthenticated: boolean;
  onRequireAuth: () => void;
}

const QUICK_PROMPTS = [
  'What should I work on today?',
  'Which tasks are overdue?',
  'What are my highest-priority tasks?',
  'Summarize my weekly progress.',
  'Which tasks are blocking my projects?'
];

export default function AiAssistant({ isAuthenticated, onRequireAuth }: AiAssistantProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [conversationId, setConversationId] = useState<number | null>(null);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);

  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [showMemory, setShowMemory] = useState(false);
  const [memoryInput, setMemoryInput] = useState('');
  const [memoryCategory, setMemoryCategory] = useState<'preference' | 'goal' | 'schedule' | 'context'>('preference');

  useEffect(() => {
    if (!isAuthenticated) return;
    api
      .getAssistantHistory()
      .then((data) => {
        if (data.conversationId) setConversationId(data.conversationId);
        if (Array.isArray(data.messages)) setMessages(data.messages);
      })
      .catch(() => {});

    api
      .getMemories()
      .then((data) => {
        if (Array.isArray(data.memories)) setMemories(data.memories);
      })
      .catch(() => {});
  }, [isAuthenticated]);

  const handleAddMemory = async () => {
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }
    if (memoryInput.trim().length < 3) {
      toast.error('Enter at least 3 characters for memory.');
      return;
    }
    try {
      const res = await api.addMemory(memoryInput.trim(), memoryCategory);
      setMemories((prev) => [res.memory, ...prev]);
      setMemoryInput('');
      toast.success('Memory saved! AI will use this context.');
    } catch (err: any) {
      toast.error(err.message || 'Failed to save memory');
    }
  };

  const handleDeleteMemory = async (id: number) => {
    try {
      await api.deleteMemory(id);
      setMemories((prev) => prev.filter((m) => m.id !== id));
      toast.success('Memory removed');
    } catch (err: any) {
      toast.error(err.message || 'Failed to remove memory');
    }
  };

  const sendMessage = async (textToSend?: string) => {
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }

    const msg = (textToSend ?? input).trim();
    if (msg.length < 2) {
      toast.error('Please enter at least 2 characters.');
      return;
    }

    setMessages((prev) => [...prev, { role: 'user', content: msg }]);
    if (!textToSend) setInput('');
    setSending(true);

    try {
      const res = await api.askAssistant(msg, conversationId);
      if (res.conversationId) setConversationId(res.conversationId);
      setMessages((prev) => [...prev, { role: 'assistant', content: res.reply }]);
    } catch (err: any) {
      toast.error(err.message || 'Assistant failed to respond');
    } finally {
      setSending(false);
    }
  };

  const handleNewChat = () => {
    setConversationId(null);
    setMessages([]);
  };

  return (
    <div className="assistant-wrapper">
      <div className="toolbar">
        <div>
          <strong>🤖 WorkSphere AI Productivity Assistant</strong>
          <p className="ai-muted-text">Grounded in your real tasks, priorities, deadlines, and Knowledge Memory.</p>
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            type="button"
            className="btn-secondary btn-inline"
            onClick={() => setShowMemory((prev) => !prev)}
          >
            🧠 Memory ({memories.length})
          </button>
          <button type="button" className="btn-secondary btn-inline" onClick={handleNewChat}>
            + New Chat
          </button>
        </div>
      </div>

      {showMemory && (
        <div className="ai-review-box" style={{ margin: '14px 24px 0' }}>
          <div className="ai-review-header">
            <h4>🧠 AI Knowledge Memory</h4>
            <span className="ai-muted-text">Persisted across Assistant, Plan Generator, and Smart Schedule</span>
          </div>
          <div className="ai-subtask-row" style={{ marginBottom: '10px' }}>
            <input
              type="text"
              placeholder="e.g., I can study 2 hours on weekdays and 5 hours on weekends"
              value={memoryInput}
              onFocus={() => {
                if (!isAuthenticated) onRequireAuth();
              }}
              onChange={(e) => setMemoryInput(e.target.value)}
              className="modal-input"
              style={{ flex: 1, minWidth: '200px' }}
            />
            <select
              value={memoryCategory}
              onChange={(e) => setMemoryCategory(e.target.value as any)}
              className="select-input"
            >
              <option value="preference">preference</option>
              <option value="schedule">schedule</option>
              <option value="goal">goal</option>
              <option value="context">context</option>
            </select>
            <button type="button" className="btn-small" onClick={handleAddMemory}>
              Save Memory
            </button>
          </div>
          {memories.length === 0 ? (
            <p className="ai-muted-text">No memories saved yet.</p>
          ) : (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {memories.map((m) => (
                <span key={m.id} className="pill pill-muted" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <span>[{m.category}] {m.content}</span>
                  <button
                    type="button"
                    onClick={() => handleDeleteMemory(m.id)}
                    style={{ background: 'none', border: 'none', color: '#f87171', cursor: 'pointer', fontWeight: 700 }}
                    title="Delete memory"
                  >
                    ✕
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="assistant-prompts">
        {QUICK_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            className="prompt-chip"
            onClick={() => sendMessage(prompt)}
            disabled={sending}
          >
            {prompt}
          </button>
        ))}
      </div>

      <div className="chat-thread">
        {messages.length === 0 ? (
          <div className="empty-state">
            Ask me anything about your workload—like <em>"What should I work on today?"</em> or <em>"Which tasks are overdue?"</em>.
          </div>
        ) : (
          messages.map((m, idx) => (
            <div key={idx} className={`chat-bubble chat-${m.role}`}>
              <div className="chat-role">{m.role === 'user' ? 'You' : 'WorkSphere AI'}</div>
              <div className="chat-text">{m.content}</div>
            </div>
          ))
        )}
        {sending && (
          <div className="chat-bubble chat-assistant">
            <div className="chat-role">WorkSphere AI</div>
            <div className="chat-text">Analyzing your tasks...</div>
          </div>
        )}
      </div>

      <div className="chat-input-bar">
        <input
          type="text"
          placeholder="Ask WorkSphere AI about your tasks, priorities, or schedule..."
          value={input}
          onFocus={() => {
            if (!isAuthenticated) onRequireAuth();
          }}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !sending) sendMessage();
          }}
          disabled={sending}
        />
        <button
          type="button"
          className="btn-primary"
          onClick={() => sendMessage()}
          disabled={sending || !input.trim()}
        >
          {sending ? 'Sending...' : 'Send'}
        </button>
      </div>
    </div>
  );
}
