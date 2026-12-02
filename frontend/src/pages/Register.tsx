import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Eye, EyeOff } from 'lucide-react';
import api from '../services/api';
import { useAuthStore } from '../store/authStore';
import { syncApi } from '../services/syncApi';
import { analyticsApi } from '../services/analyticsApi';
import { DeskLamp } from '../components/auth/DeskLamp';
import { extractApiError } from '../utils/apiError';

export default function Register() {
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [lampOn, setLampOn] = useState(true);
  const setToken = useAuthStore((state) => state.setToken);
  const setUser = useAuthStore((state) => state.setUser);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanUsername = username.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (cleanUsername.length < 3 || cleanUsername.length > 30) {
      setError('Username must be between 3 and 30 characters.');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }

    setIsSubmitting(true);
    try {
      await api.post('/auth/register', { username: cleanUsername, email: cleanEmail, password });
      
      // Auto-login after registration
      const formData = new FormData();
      formData.append('username', cleanUsername);
      formData.append('password', password);
      const loginRes = await api.post('/auth/login', formData);
      const token = loginRes.data.access_token;
      if (token) {
        localStorage.setItem('token', token);
      }

      // Migrate existing local progress to cloud
      try {
        const localProgression = localStorage.getItem('pyquest_progression');
        const localKnowledge = localStorage.getItem('pyquest_knowledge_graph');
        const localTower = localStorage.getItem('pyquest_tower_progress');
        
        let kgPayload = undefined;
        if (localKnowledge) {
          try {
            const parsedKg = JSON.parse(localKnowledge);
            if (parsedKg?.state?.graph) {
              kgPayload = parsedKg.state.graph;
            }
          } catch(e) {}
        }
        
        let towerPayload = undefined;
        if (localTower) {
          try {
            const parsedTp = JSON.parse(localTower);
            if (parsedTp?.state?.progress) {
              towerPayload = parsedTp.state.progress;
            }
          } catch(e) {}
        }
        
        if (localProgression) {
          const parsed = JSON.parse(localProgression);
          await syncApi.migrateState({
            timestamp: new Date().toISOString(),
            stats: parsed.stats,
            inventory: parsed.inventory || [],
            lessons: [],
            regions: [],
            knowledge_graph: kgPayload,
            tower_progress: towerPayload
          });
        }
      } catch (e) {
        console.warn('Migration failed', e);
      }

      // Log signup telemetry
      try {
        await analyticsApi.logEvent('signup_completed', { username: cleanUsername });
      } catch (e) {
        console.warn('Telemetry event logging failed', e);
      }

      setUser({ username: cleanUsername });
      if (token) {
        setToken(token);
      }
      navigate('/onboarding', { replace: true });
    } catch (err: any) {
      const detail = err?.response?.data?.detail;

      if (detail === 'Email already registered') {
        try {
          const formData = new FormData();
          formData.append('username', cleanEmail);
          formData.append('password', password);
          const loginRes = await api.post('/auth/login', formData);
          if (loginRes.data.access_token) {
            setUser({ username: cleanUsername || cleanEmail });
            setToken(loginRes.data.access_token);
            navigate('/world-map', { replace: true });
            return;
          }
        } catch {
          setError('This email is already registered! Click "Return to the Quest" below to sign in.');
          return;
        }
      }

      if (detail === 'Username already taken') {
        setError('Username already taken. Please choose a different username.');
        return;
      }

      setError(extractApiError(err, 'Registration failed. Please check your details.'));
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
            Pull the string or click here to sign up
          </motion.button>
        )}
      </AnimatePresence>

      {/* ─── Main Layout: Lamp (left) + Form (right) ─── */}
      <div className="relative flex flex-col md:flex-row items-center justify-center gap-8 md:gap-16 w-full max-w-4xl mx-auto px-4 md:px-8 z-10">
        
        <DeskLamp lampOn={lampOn} onToggle={() => setLampOn((prev) => !prev)} />

        {/* ─── Register Form Card (right side, in the light) ─── */}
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
                  Join the Guild
                </h2>
                <p className="mt-1 text-xs text-mid-gray text-center">Create an account to begin your Python quest</p>

                {error && (
                  <div className="mt-4 p-3 text-sm text-[#f87171] bg-[#f87171]/10 border border-[#f87171]/20 rounded-lg">
                    {error}
                  </div>
                )}

                <form className="mt-6 space-y-4" onSubmit={handleSubmit}>
                  <div>
                    <label className="block text-[10px] font-semibold uppercase tracking-widest text-mid-gray mb-1.5">
                      Username
                    </label>
                    <input
                      type="text"
                      required
                      minLength={3}
                      maxLength={30}
                      autoComplete="username"
                      className="w-full px-4 py-3 bg-black/50 border border-warm-white/10 rounded-lg focus:ring-1 focus:ring-[#FFE8DB] focus:border-[#FFE8DB] text-warm-white text-sm transition-colors placeholder:text-zinc-600"
                      placeholder="Choose a username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold uppercase tracking-widest text-mid-gray mb-1.5">
                      Email
                    </label>
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      className="w-full px-4 py-3 bg-black/50 border border-warm-white/10 rounded-lg focus:ring-1 focus:ring-[#FFE8DB] focus:border-[#FFE8DB] text-warm-white text-sm transition-colors placeholder:text-zinc-600"
                      placeholder="Enter your email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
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
                        minLength={6}
                        autoComplete="new-password"
                        className="w-full px-4 py-3 pr-10 bg-black/50 border border-warm-white/10 rounded-lg focus:ring-1 focus:ring-[#FFE8DB] focus:border-[#FFE8DB] text-warm-white text-sm transition-colors placeholder:text-zinc-600"
                        placeholder="Create a password (min 6 chars)"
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

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full px-4 py-3.5 font-bold text-near-black bg-[#FFE8DB] rounded-lg hover:bg-[#f5d8c8] hover:shadow-gold-glow transition-all duration-300 focus:outline-none uppercase tracking-wider text-sm disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    {isSubmitting ? 'Creating Account...' : 'Create Character'}
                  </button>
                </form>

                <p className="mt-5 text-center text-xs text-mid-gray">
                  Already have an account?{' '}
                  <Link to="/login" className="text-[#FFE8DB] hover:underline font-medium">
                    Return to the Quest
                  </Link>
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
