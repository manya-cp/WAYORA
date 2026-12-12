import React, { useEffect, useRef, useState } from 'react';
import { Send } from 'lucide-react';
import { ChatMessageItem } from '../../types/trip';
import { formatTimeAgo } from '../../utils/format';

const QUICK_REACTIONS = ['👍', '❤️', '🔥', '🍽️'];

interface GroupChatPanelProps {
  messages: ChatMessageItem[];
  typingUsers: string[];
  myUserId: string;
  canSend: boolean;
  onSendMessage: (text: string) => void;
  onTypingChange: (isTyping: boolean) => void;
  onToggleReaction: (messageId: string, emoji: string) => void;
}

export function GroupChatPanel({
  messages,
  typingUsers,
  myUserId,
  canSend,
  onSendMessage,
  onTypingChange,
  onToggleReaction,
}: GroupChatPanelProps) {
  const [text, setText] = useState('');
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const typingTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleInputChange = (val: string) => {
    setText(val);
    onTypingChange(true);
    if (typingTimeoutRef.current) window.clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = window.setTimeout(() => {
      onTypingChange(false);
    }, 1500);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    onSendMessage(trimmed);
    setText('');
    onTypingChange(false);
  };

  return (
    <div className="flex h-[560px] flex-col rounded-2xl border border-white/10 bg-[#101E36]/85 backdrop-blur-xl overflow-hidden">
      <div className="border-b border-white/10 px-5 py-3.5 flex items-center justify-between">
        <div>
          <h3 className="font-display text-lg font-semibold text-[#F5EFE6]">Trip Room Chat</h3>
          <p className="text-xs text-[#F5EFE6]/60">
            Real-time room messages persisted in MongoDB
          </p>
        </div>
        <span className="font-mono text-xs text-[#F5EFE6]/55 tabular-nums">
          {messages.length} messages
        </span>
      </div>

      <div className="flex-1 overflow-y-auto p-5 space-y-4">
        {messages.length === 0 ? (
          <div className="flex h-full items-center justify-center text-center text-sm text-[#F5EFE6]/55">
            No messages yet. Start coordinating arrival times, dining spots, and day plans.
          </div>
        ) : (
          messages.map((msg) => {
            const isMine = msg.sender === myUserId;
            return (
              <div
                key={msg._id}
                className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
              >
                <div className="mb-1 flex items-center gap-2 text-[11px] text-[#F5EFE6]/60">
                  <span className="font-semibold text-[#F5EFE6]/85">{msg.senderName}</span>
                  <span>·</span>
                  <span>{msg.senderRole}</span>
                  <span>·</span>
                  <span className="font-mono">{formatTimeAgo(msg.timestamp)}</span>
                </div>

                <div
                  className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                    isMine
                      ? 'bg-[#1D6FA5] text-white'
                      : 'border border-white/10 bg-[#0B1424]/85 text-[#F5EFE6]'
                  }`}
                >
                  {msg.message}
                </div>

                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  {(msg.reactions || []).map((r) => {
                    const reacted = r.users.includes(myUserId);
                    return (
                      <button
                        key={r.emoji}
                        type="button"
                        onClick={() => onToggleReaction(msg._id, r.emoji)}
                        className={`rounded-md border px-1.5 py-0.5 text-xs transition-colors ${
                          reacted
                            ? 'border-[#E8963A] bg-[#E8963A]/20 text-[#F5EFE6]'
                            : 'border-white/10 bg-white/5 text-[#F5EFE6]/75 hover:bg-white/15'
                        }`}
                      >
                        {r.emoji} <span className="font-mono text-[10px]">{r.users.length}</span>
                      </button>
                    );
                  })}
                  <div className="flex items-center gap-1 opacity-65 hover:opacity-100">
                    {QUICK_REACTIONS.map((em) => (
                      <button
                        key={em}
                        type="button"
                        onClick={() => onToggleReaction(msg._id, em)}
                        className="rounded px-1 text-xs hover:bg-white/10"
                        title={`React with ${em}`}
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {typingUsers.length > 0 && (
        <div className="px-5 py-1.5 text-xs text-[#38BDF8] bg-[#0B1424]/60 border-t border-white/5">
          {typingUsers.join(', ')} {typingUsers.length === 1 ? 'is' : 'are'} typing...
        </div>
      )}

      <form onSubmit={handleSubmit} className="border-t border-white/10 p-3.5 flex items-center gap-2.5 bg-[#0B1424]/70">
        <input
          type="text"
          value={text}
          disabled={!canSend}
          onChange={(e) => handleInputChange(e.target.value)}
          placeholder={
            canSend
              ? 'Message your travel crew...'
              : 'Viewer role cannot send chat messages (reactions enabled)'
          }
          className="flex-1 rounded-xl border border-white/15 bg-[#101E36] px-4 py-2.5 text-sm text-[#F5EFE6] placeholder:text-[#F5EFE6]/40 focus:border-[#38BDF8] focus:outline-none disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={!canSend || !text.trim()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#E8963A] px-4 py-2.5 text-xs font-semibold text-[#0B1424] hover:bg-amber-400 disabled:opacity-50"
        >
          <Send className="h-4 w-4" />
          <span>Send</span>
        </button>
      </form>
    </div>
  );
}
