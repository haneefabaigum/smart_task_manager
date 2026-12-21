import React, { useState, useEffect } from 'react';
import { toast } from 'react-hot-toast';
import { api } from '../services/api';

interface ChatMessage {
  id?: number;
  role: 'user' | 'assistant';
  content: string;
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

  useEffect(() => {
    if (!isAuthenticated) return;
    api
      .getAssistantHistory()
      .then((data) => {
        if (data.conversationId) setConversationId(data.conversationId);
        if (Array.isArray(data.messages)) setMessages(data.messages);
      })
      .catch(() => {});
  }, [isAuthenticated]);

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
          <p className="ai-muted-text">Grounded in your real tasks, priorities, deadlines, and blockers.</p>
        </div>
        <button type="button" className="btn-secondary btn-inline" onClick={handleNewChat}>
          + New Chat
        </button>
      </div>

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
