import { useState } from 'react';
import { Send, X } from 'lucide-react';
import { SOCKET_EVENTS } from '@monopoly/shared';
import { useGameStore } from '../../store/useGameStore.js';

export function ChatDrawer({ open, onClose }) {
  const { chatMessages, gameState, sendAction } = useGameStore();
  const [text, setText] = useState('');
  const [tab, setTab] = useState('chat');

  if (!open) return null;

  const handleSend = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    await sendAction(SOCKET_EVENTS.CHAT_SEND, { message: text.trim() });
    setText('');
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#050D21]/80">
      <div className="flex h-full w-full max-w-sm flex-col border-l-[3px] border-[#07132B] bg-gradient-to-b from-[#173773] to-[#0D2047] p-4 shadow-2xl">
        <div className="flex items-center justify-between border-b-[3px] border-[#07132B] pb-3">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setTab('chat')}
              className={`px-3.5 py-1.5 text-xs ${
                tab === 'chat' ? 'cr-btn-gold' : 'cr-btn-blue'
              }`}
            >
              Chat
            </button>
            <button
              type="button"
              onClick={() => setTab('log')}
              className={`px-3.5 py-1.5 text-xs ${
                tab === 'log' ? 'cr-btn-gold' : 'cr-btn-blue'
              }`}
            >
              Match Log
            </button>
          </div>
          <button type="button" onClick={onClose} className="cr-btn-red rounded-xl p-1.5">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-2 overflow-y-auto py-3">
          {tab === 'chat' ? (
            chatMessages.length === 0 ? (
              <div className="py-10 text-center text-xs font-extrabold text-[#93C5FD]">
                No chat messages yet.
              </div>
            ) : (
              chatMessages.map((msg) => (
                <div key={msg.id} className="cr-panel p-2.5 text-xs">
                  <span className="font-game text-[#FFE259] uppercase">{msg.name}: </span>
                  <span className="font-bold text-white">{msg.message}</span>
                </div>
              ))
            )
          ) : (
            (gameState?.activityLog || []).map((item, i) => (
              <div key={`${item.ts}_${i}`} className="cr-well p-2.5 text-xs font-bold text-[#DBEAFE]">
                {item.message}
              </div>
            ))
          )}
        </div>

        {tab === 'chat' && (
          <form onSubmit={handleSend} className="flex gap-2 border-t-[3px] border-[#07132B] pt-3">
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Type a message..."
              className="cr-input flex-1 px-3.5 py-2 text-xs font-bold placeholder:text-[#5B7CB3]"
            />
            <button
              type="submit"
              className="cr-btn-green flex h-10 w-10 items-center justify-center rounded-xl"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
