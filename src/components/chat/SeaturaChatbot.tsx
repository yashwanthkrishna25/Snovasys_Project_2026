import React, { useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Bot, MessageSquare, Send, Sparkles, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { chatAssistantApi } from '@/services/booking/bookingService';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export const SeaturaChatbot: React.FC = () => {
  const { user, role } = useAuth();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);

  const effectiveRole = user ? role : 'guest';

  const quickPrompts = useMemo(() => {
    if (effectiveRole === 'admin') {
      return [
        'How does inventory reconciliation work?',
        'How do I promote an organizer?',
        'Explain G1–G5 guarantees',
      ];
    }
    if (effectiveRole === 'organizer') {
      return [
        'How do I upload an event photo?',
        'Why is capacity locked above committed seats?',
        'Where do I track ticket payments?',
      ];
    }
    return [
      'Show events in Hyderabad',
      'How does the 120s hold & QR checkout work?',
      'What happens if my network drops during confirm?',
    ];
  }, [effectiveRole]);

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      content:
        'Hi! I am SEATURA Concierge (powered by Groq AI). Ask me to find events by city like Hyderabad, explain 120s holds & QR/Card checkout, or guide you through Organizer & Admin workflows.',
    },
  ]);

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
        history: nextMessages.slice(-8),
        currentPath: location.pathname,
      });
      setMessages((prev) => [...prev, { role: 'assistant', content: res.reply }]);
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
    <div className="fixed bottom-5 right-5 z-50">
      {open ? (
        <div
          role="dialog"
          aria-label="SEATURA AI Concierge"
          className="flex h-[500px] w-[350px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-card-hover"
        >
          <div className="flex items-center justify-between bg-moss-950 px-4 py-3.5 text-white">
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
                <p className="text-[10px] text-stone-400">Role-aware live concierge</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close assistant"
              className="rounded-lg p-1 text-stone-300 hover:bg-moss-800 hover:text-white"
            >
              <X size={18} />
            </button>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto bg-stone-50 p-4 text-xs">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] whitespace-pre-line rounded-2xl px-3.5 py-2.5 leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-moss text-white'
                      : 'border border-stone-200 bg-white text-moss shadow-sm'
                  }`}
                >
                  {m.content}
                </div>
              </div>
            ))}
            {sending && (
              <div className="flex justify-start">
                <div className="rounded-2xl border border-stone-200 bg-white px-3.5 py-2 text-[11px] text-stone-500">
                  Thinking…
                </div>
              </div>
            )}
          </div>

          {/* Quick prompts */}
          <div className="flex gap-1.5 overflow-x-auto border-t border-stone-200 bg-white px-3 py-2">
            {quickPrompts.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => sendMessage(prompt)}
                disabled={sending}
                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-stone-200 bg-stone-50 px-2.5 py-1 text-[10px] font-medium text-moss hover:border-coral hover:text-coral"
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
            className="flex items-center gap-2 border-t border-stone-200 bg-white p-3"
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
          className="group flex items-center gap-2.5 rounded-full bg-moss-950 px-4 py-3 text-xs font-semibold text-white shadow-card-hover transition-all hover:bg-coral"
        >
          <MessageSquare size={17} className="text-coral group-hover:text-white" />
          <span>SEATURA AI</span>
        </button>
      )}
    </div>
  );
};

