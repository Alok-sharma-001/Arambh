import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Card } from '../components/ui/Card';
import { Trophy, Flame, Shield, Share2, Check, ArrowLeft, Sparkles, Award } from 'lucide-react';
import api from '../services/api';

interface PublicProfileData {
  username: string;
  player_class: string;
  total_xp: number;
  level: number;
  rank: string;
  streak_days: number;
  inventory: Array<{ item_id: string; acquired_at: string }>;
  created_at: string;
}

export default function PublicProfile() {
  const { username } = useParams<{ username: string }>();
  const [profile, setProfile] = useState<PublicProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!username) return;
    setLoading(true);
    api.get(`/progression/profile/${username}`)
      .then((res) => {
        setProfile(res.data);
        setError(null);
      })
      .catch(() => {
        setError('Player profile not found in the Arambh realm.');
      })
      .finally(() => setLoading(false));
  }, [username]);

  const handleShare = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0a0a0c] pt-[72px] flex items-center justify-center">
        <div className="w-10 h-10 border-4 border-gold/20 border-t-gold rounded-full animate-spin" />
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="min-h-screen bg-[#0a0a0c] pt-[100px] px-4 text-center">
        <Card className="max-w-md mx-auto p-8 border-red-900/30">
          <Shield className="w-16 h-16 text-red-500 mx-auto mb-4" />
          <h2 className="text-xl font-bold text-warm-white">Player Not Found</h2>
          <p className="text-mid-gray text-xs mt-2 mb-6">{error}</p>
          <Link to="/" className="px-6 py-2.5 bg-gold text-near-black font-bold text-xs uppercase tracking-wider rounded-lg">
            Return to Home
          </Link>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0a0a0c] text-warm-white pt-[90px] pb-24 px-4 sm:px-6 max-w-4xl mx-auto">
      <div className="mb-6 flex items-center justify-between">
        <Link to="/world-map" className="inline-flex items-center gap-2 text-xs font-bold text-mid-gray hover:text-gold transition-colors">
          <ArrowLeft size={14} /> Back to Kingdom
        </Link>
        <button
          onClick={handleShare}
          className="px-4 py-2 rounded-lg bg-gold/10 border border-gold/30 text-gold hover:bg-gold/20 text-xs font-bold transition-all flex items-center gap-2"
        >
          {copied ? <Check size={14} className="text-emerald-400" /> : <Share2 size={14} />}
          {copied ? 'Link Copied!' : 'Share Profile'}
        </button>
      </div>

      <Card className="p-8 border-gold/30 relative overflow-hidden space-y-8">
        <div className="absolute top-0 right-0 w-80 h-80 bg-gold/5 blur-[90px] rounded-full pointer-events-none" />

        {/* Header Hero */}
        <div className="flex flex-col sm:flex-row items-center gap-6 border-b border-warm-white/10 pb-8 text-center sm:text-left">
          <div className="w-24 h-24 rounded-2xl bg-gradient-to-br from-gold/20 to-amber-900/40 border-2 border-gold/40 flex items-center justify-center text-4xl shadow-xl shrink-0">
            ⚔️
          </div>
          <div className="space-y-1">
            <span className="text-[10px] font-mono font-bold uppercase tracking-[0.2em] text-gold bg-gold/10 px-2.5 py-1 rounded-full border border-gold/20">
              {profile.player_class} Mage
            </span>
            <h1 className="text-3xl font-display font-bold text-white mt-1">{profile.username}</h1>
            <p className="text-xs text-mid-gray">
              Rank: <strong className="text-gold">{profile.rank}</strong> • Level {profile.level}
            </p>
          </div>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
          <div className="p-4 rounded-xl bg-black/40 border border-warm-white/[0.08] text-center">
            <span className="text-[10px] uppercase tracking-wider text-mid-gray">Total XP</span>
            <p className="text-xl font-mono font-bold text-gold mt-1 flex items-center justify-center gap-1">
              <Sparkles size={16} /> {profile.total_xp.toLocaleString()}
            </p>
          </div>
          <div className="p-4 rounded-xl bg-black/40 border border-warm-white/[0.08] text-center">
            <span className="text-[10px] uppercase tracking-wider text-mid-gray">Daily Streak</span>
            <p className="text-xl font-mono font-bold text-amber-400 mt-1 flex items-center justify-center gap-1">
              <Flame size={16} /> {profile.streak_days} Days
            </p>
          </div>
          <div className="p-4 rounded-xl bg-black/40 border border-warm-white/[0.08] text-center col-span-2 sm:col-span-1">
            <span className="text-[10px] uppercase tracking-wider text-mid-gray">Artifacts Found</span>
            <p className="text-xl font-mono font-bold text-purple-400 mt-1 flex items-center justify-center gap-1">
              <Award size={16} /> {profile.inventory.length}
            </p>
          </div>
        </div>

        {/* Artifact Showcase */}
        <div>
          <h3 className="text-sm font-bold uppercase tracking-wider text-mid-gray mb-4">Unlocked Artifacts</h3>
          {profile.inventory.length === 0 ? (
            <p className="text-xs text-mid-gray italic">No artifacts collected yet.</p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {profile.inventory.map((item, idx) => (
                <div key={idx} className="p-3 rounded-lg bg-black/60 border border-warm-white/10 flex items-center gap-2.5">
                  <Trophy size={16} className="text-gold shrink-0" />
                  <span className="text-xs font-medium truncate capitalize">{item.item_id.replace('-', ' ')}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
