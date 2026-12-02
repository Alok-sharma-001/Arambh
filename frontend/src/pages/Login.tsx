import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Eye, EyeOff } from 'lucide-react';
import api from '../services/api';
import { useAuthStore } from '../store/authStore';
import { syncApi } from '../services/syncApi';
import { ForgotPasswordModal } from '../components/auth/ForgotPasswordModal';
import { DeskLamp } from '../components/auth/DeskLamp';
import { extractApiError } from '../utils/apiError';

export default function Login() {
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [lampOn, setLampOn] = useState(true);
  const [showForgotModal, setShowForgotModal] = useState(false);
  const setToken = useAuthStore((state) => state.setToken);
  const setUser = useAuthStore((state) => state.setUser);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('username', username.trim());
      formData.append('password', password);

      const response = await api.post('/auth/login', formData);
      const token = response.data.access_token;
      if (token) {
        localStorage.setItem('token', token);
      }

      // Pull state from cloud before updating reactive auth state
      try {
        const cloudState = await syncApi.pullState();
        if (cloudState.stats) {
          localStorage.setItem('pyquest_progression', JSON.stringify({
            stats: cloudState.stats,
            inventory: cloudState.inventory
          }));
        }
      } catch (e) {
        console.warn('Failed to pull state upon login', e);
      }

      setUser({ username: username.trim() });
      if (token) {
        setToken(token);
      }
      navigate('/world-map', { replace: true });
    } catch (err: any) {
      setError(extractApiError(err, 'Login failed'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-black relative overflow-hidden font-body flex items-center justify-center py-8">
      
      {/* Prompt text at top */}
      <AnimatePresence>
        {!lampOn && (
          <motion.button
            type="button"
            onClick={() => setLampOn(true)}
            className="absolute top-12 left-1/2 -translate-x-1/2 text-zinc-400 hover:text-[#FFE8DB] text-[10px] sm:text-xs uppercase tracking-[0.3em] font-mono z-40 text-center cursor-pointer transition-colors"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.4 }}
          >
            Pull the string or click here to sign in
          </motion.button>
        )}
      </AnimatePresence>

      {/* ─── Main Layout: Lamp (left) + Form (right) ─── */}
      <div className="relative flex flex-col md:flex-row items-center justify-center gap-8 md:gap-16 w-full max-w-4xl mx-auto px-4 md:px-8 z-10">
        
        <DeskLamp lampOn={lampOn} onToggle={() => setLampOn((prev) => !prev)} />

        {/* ─── Login Form Card (right side, in the light) ─── */}
        <AnimatePresence>
          {lampOn && (
            <motion.div
              className="relative z-30 w-full max-w-sm md:ml-4"
              initial={{ opacity: 0, x: 40, scale: 0.95 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 30, scale: 0.95 }}
              transition={{ duration: 0.5, delay: 0.15, ease: 'easeOut' }}
            >
              <div className="p-8 sm:p-9 bg-[#111111]/90 backdrop-blur-2xl rounded-2xl shadow-2xl border border-warm-white/[0.08]">
                <h2 className="text-2xl font-display font-bold text-warm-white text-center">
                  Welcome Back
                </h2>
                <p className="mt-1 text-xs text-mid-gray text-center">Enter your credentials to continue</p>

                {error && (
                  <div className="mt-4 p-3 text-sm text-[#f87171] bg-[#f87171]/10 border border-[#f87171]/20 rounded-lg">
                    {error}
                  </div>
                )}

                <form className="mt-6 space-y-4" onSubmit={handleSubmit}>
                  <div>
                    <label className="block text-[10px] font-semibold uppercase tracking-widest text-mid-gray mb-1.5">
                      Username or Email
                    </label>
                    <input
                      type="text"
                      required
                      autoComplete="username"
                      className="w-full px-4 py-3 bg-black/50 border border-warm-white/10 rounded-lg focus:ring-1 focus:ring-[#FFE8DB] focus:border-[#FFE8DB] text-warm-white text-sm transition-colors placeholder:text-zinc-600"
                      placeholder="Enter username or email"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold uppercase tracking-widest text-mid-gray mb-1.5">
                      Password
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        className="w-full px-4 py-3 pr-10 bg-black/50 border border-warm-white/10 rounded-lg focus:ring-1 focus:ring-[#FFE8DB] focus:border-[#FFE8DB] text-warm-white text-sm transition-colors placeholder:text-zinc-600"
                        placeholder="Enter password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-warm-white transition-colors"
                        title={showPassword ? "Hide password" : "Show password"}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                      >
                        {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button 
                      type="button" 
                      onClick={() => setShowForgotModal(true)}
                      className="text-[10px] text-[#FFE8DB] hover:underline cursor-pointer font-medium"
                    >
                      Forgot Password?
                    </button>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full px-4 py-3.5 font-bold text-near-black bg-[#FFE8DB] rounded-lg hover:bg-[#f5d8c8] hover:shadow-gold-glow transition-all duration-300 focus:outline-none uppercase tracking-wider text-sm disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    {isSubmitting ? 'Signing In...' : 'Sign In'}
                  </button>
                </form>

                <p className="mt-5 text-center text-xs text-mid-gray">
                  Don't have an account?{' '}
                  <Link to="/register" className="text-[#FFE8DB] hover:underline font-medium">
                    Join the Guild
                  </Link>
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Password Reset Modal */}
        <ForgotPasswordModal isOpen={showForgotModal} onClose={() => setShowForgotModal(false)} />
      </div>
    </div>
  );
}
