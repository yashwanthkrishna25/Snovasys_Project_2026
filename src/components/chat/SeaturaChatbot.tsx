import React, { useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowUpRight, Bot, Copy, MessageSquare, RotateCcw, Send, Sparkles, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { chatAssistantApi } from '@/services/booking/bookingService';

interface SuggestedAction {
  label: string;
  to: string;
}

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  actions?: SuggestedAction[];
}

export const SeaturaChatbot: React.FC = () => {
  const { user, role } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  const effectiveRole = user ? role : 'guest';

  const quickPrompts = useMemo(() => {
    if (effectiveRole === 'admin') {
      return [
        'How does inventory reconciliation work?',
        'How do I broadcast an announcement?',
        'Summarize platform G1–G5 guarantees',
      ];
    }
    if (effectiveRole === 'organizer') {
      return [
        'How do I verify an attendee QR / booking code?',
        'How do I upload an event cover photo?',
        'Where can I export my payments CSV?',
      ];
    }
    return [
      'Show live events in Hyderabad',
      'How does the 120s hold & QR checkout work?',
      'What happens if my network drops during confirm?',
    ];
  }, [effectiveRole]);

  const initialGreeting: ChatMessage = {
    role: 'assistant',
    content:
      'Hi! I am SEATURA AI Concierge (powered by Groq). Ask me to find events by city like Hyderabad, explain 120s holds & QR/Card checkout, or guide you through Attendee, Organizer, and Admin tools.',
    actions: [
      { label: 'Explore Hyderabad', to: '/events?location=Hyderabad' },
      { label: 'Browse All Events', to: '/events' },
    ],
  };

  const [messages, setMessages] = useState<ChatMessage[]>([initialGreeting]);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    const nextMessages: ChatMessage[] = [...messages, { role: 'user', content: trimmed }];
    setMessages(nextMessages);
    setInput('');
    setSending(true);

    try {
      const res = await chatAssistantApi({
        message: trimmed,
        history: nextMessages.slice(-8).map((m) => ({ role: m.role, content: m.content })),
        currentPath: location.pathname,
      });
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: res.reply,
          actions: res.suggestedActions,
        },
      ]);
    } catch (err: unknown) {
      const fallback =
        err instanceof Error ? err.message : 'Unable to reach assistant right now.';
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: `Assistant notice: ${fallback}`,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed bottom-3 right-3 sm:bottom-5 sm:right-5 z-50">
      {open ? (
        <div
          role="dialog"
          aria-label="SEATURA AI Concierge"
          className="flex h-[min(520px,calc(100vh-5rem))] w-[calc(100vw-1.5rem)] sm:w-[370px] flex-col overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-card-hover dark:border-moss-700 dark:bg-moss-950"
        >
          <div className="flex items-center justify-between bg-moss-950 px-4 py-3.5 text-white border-b border-moss-800">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-coral text-white">
                <Bot size={18} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-serif text-sm font-semibold">SEATURA AI</span>
                  <span className="rounded-full bg-coral/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-coral-300">
                    {effectiveRole}
                  </span>
                </div>
                <p className="text-[10px] text-stone-400">Role-aware live Groq assistant</p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setMessages([initialGreeting])}
                aria-label="Reset conversation"
                title="Reset chat"
                className="rounded-lg p-1.5 text-stone-300 hover:bg-moss-800 hover:text-white"
              >
                <RotateCcw size={15} />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close assistant"
                className="rounded-lg p-1.5 text-stone-300 hover:bg-moss-800 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto bg-stone-50 p-4 text-xs dark:bg-[#0F1410]">
            {messages.map((m, idx) => (
              <div key={idx} className="space-y-1.5">
                <div className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`group relative max-w-[88%] whitespace-pre-line rounded-2xl px-3.5 py-2.5 leading-relaxed ${
                      m.role === 'user'
                        ? 'bg-moss text-white dark:bg-coral'
                        : 'border border-stone-200 bg-white text-moss shadow-sm dark:border-moss-800 dark:bg-moss-900 dark:text-stone-100'
                    }`}
                  >
                    {m.content}
                    {m.role === 'assistant' && (
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(m.content);
                          setCopiedIdx(idx);
                          setTimeout(() => setCopiedIdx(null), 1500);
                        }}
                        aria-label="Copy response"
                        className="mt-2 inline-flex items-center gap-1 text-[10px] text-stone-500 hover:text-coral dark:text-stone-400"
                      >
                        <Copy size={10} />
                        {copiedIdx === idx ? 'Copied' : 'Copy'}
                      </button>
                    )}
                  </div>
                </div>

                {m.actions && m.actions.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pl-1">
                    {m.actions.map((act) => (
                      <button
                        key={act.to + act.label}
                        type="button"
                        onClick={() => {
                          navigate(act.to);
                          setOpen(false);
                        }}
                        className="inline-flex items-center gap-1 rounded-full border border-coral/40 bg-coral-50 px-2.5 py-1 text-[10px] font-semibold text-coral-700 hover:bg-coral hover:text-white dark:bg-coral/15 dark:text-coral-300"
                      >
                        <span>{act.label}</span>
                        <ArrowUpRight size={11} />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {sending && (
              <div className="flex justify-start">
                <div className="rounded-2xl border border-stone-200 bg-white px-3.5 py-2 text-[11px] text-stone-500 dark:border-moss-800 dark:bg-moss-900 dark:text-stone-300">
                  Thinking…
                </div>
              </div>
            )}
          </div>

          <div className="flex gap-1.5 overflow-x-auto border-t border-stone-200 bg-white px-3 py-2 dark:border-moss-800 dark:bg-moss-950">
            {quickPrompts.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => sendMessage(prompt)}
                disabled={sending}
                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-stone-200 bg-stone-50 px-2.5 py-1 text-[10px] font-medium text-moss hover:border-coral hover:text-coral dark:border-moss-700 dark:bg-moss-900 dark:text-stone-200"
              >
                <Sparkles size={10} className="text-coral" />
                {prompt}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(input);
            }}
            className="flex items-center gap-2 border-t border-stone-200 bg-white p-3 dark:border-moss-800 dark:bg-moss-950"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={`Ask as ${effectiveRole}…`}
              className="input-editorial py-2 text-xs"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              aria-label="Send message"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-coral text-white transition-colors hover:bg-coral-600 disabled:opacity-40"
            >
              <Send size={15} />
            </button>
          </form>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open SEATURA AI assistant"
          className="group flex items-center gap-2 rounded-full bg-moss-950 px-3 py-2 text-[11px] sm:gap-2.5 sm:px-4 sm:py-3 sm:text-xs font-semibold text-white shadow-card-hover ring-1 ring-moss-700 transition-all hover:bg-coral"
        >
          <MessageSquare size={15} className="text-coral group-hover:text-white" />
          <span>SEATURA AI</span>
        </button>
      )}
    </div>
  );
};
