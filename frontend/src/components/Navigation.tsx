import { useState, useEffect } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { usePlayer } from '@/context/PlayerContext';
import { useAuthStore } from '@/store/authStore';
import { useProgressionStore } from '@/store/progressionStore';
import { audioEngine } from '@/lib/audioEngine';
import { LogOut, Home, MapPin, Swords, BookOpen, Brain, Trophy, Flame, Sparkles, MessageSquare, Volume2, VolumeX } from 'lucide-react';
import { useTour } from '../context/TourContext';
import { motion } from 'framer-motion';
import { LanguageSelector } from './ui/LanguageSelector';
import { UserReviewModal } from './ui/UserReviewModal';

const navLinks = [
  { label: 'World Map', path: '/world-map' },
  { label: 'Training', path: '/training/loops-desert' },
  { label: 'Library', path: '/library' },
  { label: 'Vault', path: '/vault' },
  { label: 'Artifacts', path: '/artifacts' },
  { label: 'Dashboard', path: '/dashboard' },
];


const mobileTabItems = [
  { label: 'Map', path: '/world-map', icon: MapPin },
  { label: 'Train', path: '/training/loops-desert', icon: Swords },
  { label: 'Library', path: '/library', icon: BookOpen },
  { label: 'Vault', path: '/vault', icon: Brain },
  { label: 'Home', path: '/dashboard', icon: Home },
];

export default function Navigation() {
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [isAudioMuted, setIsAudioMuted] = useState(audioEngine.isAudioMuted());
  const { player } = usePlayer();
  const stats = useProgressionStore((state) => state.stats);
  const { startTour } = useTour();
  const location = useLocation();
  const navigate = useNavigate();
  const token = useAuthStore((state) => state.token);
  const logout = useAuthStore((state) => state.logout);

  const streakDays = Math.max(1, stats?.daily_streak || stats?.streak_days || 1);

  const toggleAudioMute = () => {
    const nextMute = !isAudioMuted;
    audioEngine.setMuted(nextMute);
    setIsAudioMuted(nextMute);
    if (!nextMute) {
      audioEngine.playClick();
    }
  };

  const username = (() => {
    if (!token) return null;
    try {
      const base64Url = token.split('.')[1];
      const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
      return JSON.parse(window.atob(base64)).sub || null;
    } catch {
      return null;
    }
  })();

  const isAdmin = username === 'founder' || username === 'admin';
  const visibleLinks = isAdmin 
    ? [...navLinks, { label: 'Founder', path: '/admin' }]
    : navLinks;

  const confirmLogout = () => {
    logout();
    setShowLogoutConfirm(false);
    navigate('/');
  };

  return (
    <>
      {/* ─── Top Navigation Bar ─── */}
      <nav id="navigation-bar" className="fixed top-0 left-0 right-0 z-40 h-[60px] bg-black/70 backdrop-blur-xl border-b border-warm-white/10">
        <div className="max-w-[1380px] mx-auto h-full flex items-center justify-between px-5 md:px-8 lg:px-10">
          <div className="flex items-center gap-10 lg:gap-16 h-full">
            {/* Brand */}
            <Link to="/" className="font-mono text-base font-bold tracking-[0.25em] text-gold hover:opacity-80 transition-opacity flex items-center gap-2 shrink-0">
              <span>⚔️</span> ARAMBH
            </Link>

            {/* Desktop Nav Links */}
            <div className="hidden md:flex items-center gap-6 lg:gap-8 h-full">
              {visibleLinks.map((link) => {
                const isActive = location.pathname === link.path || 
                  (link.path === '/world-map' && location.pathname.startsWith('/world-map')) ||
                  (link.path.startsWith('/training') && location.pathname.startsWith('/training'));
                return (
                  <Link
                    key={link.label}
                    to={link.path}
                    aria-current={isActive ? 'page' : undefined}
                    className={`relative h-full flex items-center text-[11px] font-bold uppercase tracking-[0.14em] transition-colors duration-300 ${
                      isActive ? 'text-gold' : 'text-warm-white/70 hover:text-gold'
                    }`}
                  >
                    {link.label}
                    {isActive && (
                      <motion.div 
                        layoutId="active-nav-indicator"
                        className="absolute bottom-0 left-0 right-0 h-[2px] bg-gold shadow-[0_0_8px_rgba(255,232,219,0.6)]"
                        transition={{ type: "spring", stiffness: 380, damping: 30 }}
                      />
                    )}
                  </Link>
                );
              })}
            </div>
          </div>


          {/* Right Side Actions (desktop) */}
          <div className="hidden md:flex items-center gap-4 lg:gap-6">
            {token ? (
              <div className="flex items-center gap-4 lg:gap-6">
                {/* Flame Streak Indicator */}
                <div
                  id="streak-counter"
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-400 font-mono text-[11px] shadow-[0_0_12px_rgba(245,158,11,0.2)] animate-pulse"
                  title={`${streakDays} Day Login Streak! Complete daily quests to maintain.`}
                >
                  <Flame className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                  <span className="font-extrabold">{streakDays}d Streak</span>
                </div>

                {/* Level / XP Tracker */}
                <div id="xp-badge" className="flex items-center gap-2 border-l border-warm-white/10 pl-4 lg:pl-6">
                  {/* Level Circle */}
                  <div className="w-4.5 h-4.5 rounded-full border border-gold/40 flex items-center justify-center bg-gold/10" title="Level">
                    <span className="font-mono text-[9px] font-bold text-gold">{player.level}</span>
                  </div>
                  {/* XP */}
                  <span className="font-mono text-[11px] text-gold/80 tabular-nums">{player.totalXP.toLocaleString()} XP</span>
                </div>

                {/* Minimal Utility Icons */}
                <div className="flex items-center gap-3 border-l border-warm-white/10 pl-4 lg:pl-6">
                  {/* Global Sound Effects Toggle */}
                  <button
                    onClick={toggleAudioMute}
                    className="text-mid-gray hover:text-gold transition-colors p-1"
                    title={isAudioMuted ? "Unmute Sound FX" : "Mute Sound FX"}
                  >
                    {isAudioMuted ? (
                      <VolumeX size={15} className="text-red-400" />
                    ) : (
                      <Volume2 size={15} className="text-gold" />
                    )}
                  </button>

                  <LanguageSelector />
                  <button 
                    onClick={() => setShowReviewModal(true)}
                    className="text-mid-gray hover:text-amber-400 transition-colors p-1 flex items-center gap-1 text-[11px] font-mono"
                    title="Leave a Review / Community Opinion"
                  >
                    <MessageSquare size={14} className="text-amber-400" />
                    <span className="hidden lg:inline text-amber-400/90 font-bold">Review</span>
                  </button>
                  <button 
                    onClick={startTour}
                    className="text-mid-gray hover:text-gold transition-colors p-1"
                    title="Tour Guide"
                  >
                    <Sparkles size={14} />
                  </button>
                  <button 
                    onClick={() => setShowLogoutConfirm(true)}
                    className="text-mid-gray hover:text-warm-white transition-colors p-1"
                    title="Sign Out"
                  >
                    <LogOut size={14} />
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-4">
                <Link to="/login" className="text-xs font-semibold text-warm-white/80 hover:text-gold transition-colors">
                  Login
                </Link>
                <Link to="/register" className="text-xs font-bold text-near-black bg-gold px-3.5 py-1.5 rounded-lg hover:bg-[#d4b76e] transition-colors shadow-sm">
                  Join Guild
                </Link>
              </div>
            )}
          </div>

          {/* Mobile: Streak + XP badge + logout (top right, no hamburger) */}
          <div className="md:hidden flex items-center gap-3">
            {token ? (
              <>
                {/* Mobile Streak */}
                <div id="streak-counter-mobile" className="flex items-center gap-1 text-amber-500 font-mono text-xs">
                  <Flame className="w-3.5 h-3.5" />
                  <span className="font-bold">3</span>
                </div>

                {/* Level / XP */}
                <div id="xp-badge-mobile" className="flex items-center gap-2">
                  <div className="w-5 h-5 rounded-full border border-gold/40 flex items-center justify-center bg-gold/10">
                    <span className="font-mono text-[9px] font-bold text-gold">{player.level}</span>
                  </div>
                  <span className="font-mono text-[11px] text-gold/80 tabular-nums">{player.totalXP.toLocaleString()}</span>
                </div>

                {/* Minimal Icons for Mobile Top Nav */}
                <button 
                  onClick={startTour}
                  className="text-mid-gray hover:text-gold transition-colors p-1"
                  title="Tour Guide"
                >
                  <Sparkles size={15} />
                </button>
                <button 
                  onClick={() => setShowLogoutConfirm(true)}
                  className="text-mid-gray hover:text-warm-white transition-colors p-1"
                  title="Sign Out"
                >
                  <LogOut size={15} />
                </button>
              </>
            ) : (
              <Link to="/login" className="text-xs font-bold text-near-black bg-gold px-3 py-1.5 rounded">
                Login
              </Link>
            )}
          </div>
        </div>
      </nav>

      {/* ─── Mobile Bottom Tab Bar ─── */}
      {token && (
        <div id="navigation-bar-mobile" className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#070708]/98 backdrop-blur-xl border-t border-warm-white/[0.06] pb-[env(safe-area-inset-bottom,0px)]">
          <div className="flex items-center justify-around h-16 px-1">
            {mobileTabItems.map((item) => {
              const isActive = location.pathname === item.path || 
                (item.path === '/world-map' && location.pathname.startsWith('/world-map')) ||
                (item.path === '/training/loops-desert' && location.pathname.startsWith('/training'));
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  aria-current={isActive ? 'page' : undefined}
                  className="flex flex-1 flex-col items-center justify-center h-14 relative group select-none"
                  style={{ minWidth: '48px' }}
                >
                  {/* Active indicator pill (animated with framer-motion) */}
                  {isActive && (
                    <motion.div 
                      layoutId="mobile-active-tab-indicator"
                      className="absolute top-0 left-1/2 -translate-x-1/2 w-6 h-[2px] rounded-full bg-gold shadow-[0_0_10px_rgba(255,232,219,0.8)]"
                      transition={{ type: "spring", stiffness: 380, damping: 30 }}
                    />
                  )}
                  <item.icon
                    size={19}
                    className={`transition-all duration-200 ${
                      isActive ? 'text-gold scale-105' : 'text-zinc-500 hover:text-zinc-400'
                    }`}
                    strokeWidth={isActive ? 2.2 : 1.8}
                  />
                  <span
                    className={`text-[9px] font-bold uppercase tracking-wider mt-1 transition-colors duration-200 ${
                      isActive ? 'text-gold' : 'text-zinc-500 group-hover:text-zinc-400'
                    }`}
                  >
                    {item.label}
                  </span>
                </NavLink>
              );
            })}
          </div>
        </div>
      )}

      {/* Logout Confirmation Modal */}
      {showLogoutConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-near-black/80 backdrop-blur-sm" onClick={() => setShowLogoutConfirm(false)} />
          <div className="relative bg-[#121212] border border-warm-white/10 rounded-2xl p-8 max-w-md w-full shadow-2xl animate-in fade-in zoom-in duration-200">
            <h3 className="text-2xl font-display font-bold text-warm-white mb-2">Leave the Realm?</h3>
            <p className="text-mid-gray mb-8">Are you sure you want to log out? Your progress is safely saved in the cloud.</p>
            <div className="flex gap-4">
              <button
                onClick={() => setShowLogoutConfirm(false)}
                className="flex-1 px-4 py-3 rounded-lg border border-warm-white/10 text-warm-white font-medium hover:bg-warm-white/5 transition-colors"
              >
                Stay
              </button>
              <button
                onClick={confirmLogout}
                className="flex-1 px-4 py-3 rounded-lg bg-gold text-near-black font-bold hover:bg-[#d4b76e] hover:shadow-gold-glow transition-all"
              >
                Log Out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Community Review / Opinion Modal */}
      <UserReviewModal isOpen={showReviewModal} onClose={() => setShowReviewModal(false)} />
    </>
  );
}
