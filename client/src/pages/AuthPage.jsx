import { useState } from 'react';
import { ArrowLeft, Crown, Dices } from 'lucide-react';
import { useAuthStore } from '../store/useAuthStore.js';

export function AuthPage({ initialMode = 'login', onBack }) {
  const { login, register, loading, error } = useAuthStore();
  const [mode, setMode] = useState(initialMode);
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (mode === 'login') {
      await login(username, password);
    } else {
      await register(name, username, password);
    }
  };

  return (
    <div className="game-surface min-h-[100dvh] w-full">
      <div className="mx-auto flex min-h-[100dvh] w-full max-w-5xl flex-col justify-between px-5 py-6 md:px-8">
        <div>
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="cr-btn-blue flex items-center gap-1.5 px-4 py-2 text-xs"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Back</span>
            </button>
          )}
        </div>

        <div className="my-auto py-5">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="relative mb-3 flex h-16 w-16 items-center justify-center rounded-2xl border-[3px] border-[#261200] bg-gradient-to-b from-[#FFE259] to-[#F48C06] text-[#261200] shadow-[0_5px_0_#9E4B00]">
            <Dices className="h-9 w-9" />
            <Crown className="absolute -top-3.5 h-6 w-6 text-[#FFE259] drop-shadow-[0_2px_0_#261200]" />
          </div>
          <h1 className="font-game cr-stroke-gold text-3xl text-[#FFE259] uppercase">
            Monoly
          </h1>
          <p className="mt-1 text-xs font-extrabold tracking-wide text-[#93C5FD] uppercase">
            Classic US Edition ($) • Real-Time Arena
          </p>
        </div>

        <div className="cr-panel-lg mx-auto w-full max-w-sm p-5">
          <div className="mb-5 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setMode('login')}
              className={`py-2.5 text-sm ${
                mode === 'login' ? 'cr-btn-gold' : 'cr-btn-slate'
              }`}
            >
              Log In
            </button>
            <button
              type="button"
              onClick={() => setMode('register')}
              className={`py-2.5 text-sm ${
                mode === 'register' ? 'cr-btn-gold' : 'cr-btn-slate'
              }`}
            >
              Sign Up
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === 'register' && (
              <div>
                <label className="mb-1.5 block text-[11px] font-black tracking-wide text-[#93C5FD] uppercase">
                  Display Name
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Alex Mercer"
                  className="cr-input w-full px-3.5 py-3 text-sm font-bold placeholder:text-[#5B7CB3]"
                />
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-[11px] font-black tracking-wide text-[#93C5FD] uppercase">
                Username
              </label>
              <input
                type="text"
                required
                minLength={3}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="lowercase_letters_numbers"
                className="cr-input w-full px-3.5 py-3 text-sm font-bold placeholder:text-[#5B7CB3]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-[11px] font-black tracking-wide text-[#93C5FD] uppercase">
                Password
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="cr-input w-full px-3.5 py-3 text-sm font-bold placeholder:text-[#5B7CB3]"
              />
            </div>

            {error && (
              <div className="rounded-xl border-2 border-[#FF7070] bg-[#4A0D0D] px-3.5 py-2.5 text-xs font-extrabold text-white">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="cr-btn-green w-full py-3.5 text-base"
            >
              {loading ? 'Loading...' : mode === 'login' ? 'Enter Arena' : 'Create Account'}
            </button>
          </form>
        </div>
      </div>

        <div className="text-center text-[11px] font-extrabold text-[#93C5FD]">
          All 9 3D Tokens are unlocked for free.
        </div>
      </div>
    </div>
  );
}
