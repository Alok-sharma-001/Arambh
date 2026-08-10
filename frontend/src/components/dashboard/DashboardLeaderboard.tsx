import { useState, useMemo, useEffect } from 'react';
import { useLeaderboardStore } from '@/store/leaderboardStore';
import {
  Trophy,
  Crown,
  Medal,
  Flame,
  Search,
  ChevronUp,
  ChevronDown,
  Minus,
  Target,
  Star,
  Users,
  Zap,
  Shield
} from 'lucide-react';

type SortField = 'rank' | 'total_xp' | 'regions_completed' | 'artifacts_collected' | 'streak';

const getAvatar = (name: string) => {
  const avatars = ['🧑‍💻', '🧙‍♀️', '🐉', '⚔️', '🛡️', '🦊', '🦉', '🐺', '✨', '⚡'];
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return avatars[Math.abs(hash) % avatars.length];
};

export function DashboardLeaderboard() {
  const { entries, isLoading, fetchLeaderboard } = useLeaderboardStore();
  const [sortField, setSortField] = useState<SortField>('rank');
  const [sortAsc, setSortAsc] = useState(true);
  const [query, setQuery] = useState('');

  useEffect(() => {
    fetchLeaderboard();
  }, [fetchLeaderboard]);

  const data = useMemo(() => {
    return entries.map((entry) => ({
      ...entry,
      avatar: getAvatar(entry.username)
    }));
  }, [entries]);

  const filteredData = useMemo(() => {
    let d = [...data];
    if (query.trim()) {
      d = d.filter((e) => e.username.toLowerCase().includes(query.toLowerCase()));
    }
    d.sort((a, b) => {
      const aVal = a[sortField];
      const bVal = b[sortField];
      if (sortField === 'rank') return sortAsc ? aVal - bVal : bVal - aVal;
      return sortAsc ? (bVal as number) - (aVal as number) : (aVal as number) - (bVal as number);
    });
    return d;
  }, [data, sortField, sortAsc, query]);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(true);
    }
  };

  const SortIcon = ({ field }: { field: SortField }) => {
    if (sortField !== field) return <Minus size={10} className="text-mid-gray/30" />;
    return sortAsc ? (
      <ChevronUp size={12} className="text-gold" />
    ) : (
      <ChevronDown size={12} className="text-gold" />
    );
  };

  const currentUser = data.find((e) => e.is_current_user);
  const top3 = data.slice(0, 3);

  return (
    <div id="dashboard-leaderboard" className="rounded-2xl border border-warm-white/[0.08] bg-deep-charcoal/40 p-6 shadow-xl space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-warm-white/[0.06] pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-lg bg-gold/10 text-gold">
              <Trophy size={18} />
            </span>
            <h2 className="font-display text-xl font-bold text-warm-white">Guild Leaderboard</h2>
          </div>
          <p className="text-xs text-mid-gray mt-1">Compete with fellow Python mages & climb the ranks.</p>
        </div>

        {/* Search */}
        <div className="relative w-full sm:w-auto">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-mid-gray" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search players..."
            className="h-9 w-full sm:w-[200px] rounded-lg border border-warm-white/[0.08] bg-black/40 pl-9 pr-3 text-xs text-warm-white outline-none placeholder:text-mid-gray/50 focus:border-gold/40 transition-colors"
          />
        </div>
      </div>

      {/* Top 3 Podium */}
      {top3.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {top3.map((entry, idx) => {
            const podiumColors = [
              { bg: 'rgba(200,164,94,0.08)', border: 'rgba(200,164,94,0.30)', accent: '#c8a45e', icon: Crown },
              { bg: 'rgba(192,192,192,0.06)', border: 'rgba(192,192,192,0.20)', accent: '#c0c0c0', icon: Medal },
              { bg: 'rgba(205,127,50,0.06)', border: 'rgba(205,127,50,0.20)', accent: '#cd7f32', icon: Medal },
            ];
            const cfg = podiumColors[idx];
            const Icon = cfg.icon;

            return (
              <div
                key={entry.rank}
                className="relative overflow-hidden rounded-xl border p-4 text-center transition-all hover:-translate-y-0.5"
                style={{
                  borderColor: cfg.border,
                  background: `linear-gradient(170deg, rgba(20,20,22,0.95), rgba(10,10,12,0.98)), radial-gradient(circle at 50% 0%, ${cfg.bg}, transparent 60%)`,
                }}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-mono font-bold" style={{ color: cfg.accent }}>
                    <Icon size={14} /> #{entry.rank}
                  </div>
                  <span className="text-[10px] font-mono text-mid-gray">Lv {entry.level}</span>
                </div>

                <div className="mt-2 mx-auto flex h-12 w-12 items-center justify-center rounded-full border text-2xl"
                  style={{ borderColor: `${cfg.accent}40`, backgroundColor: `${cfg.accent}10` }}
                >
                  {entry.avatar}
                </div>

                <h3 className="mt-2 font-display text-sm font-bold text-warm-white truncate">{entry.username}</h3>
                
                <div className="mt-3 flex items-center justify-center gap-3 text-xs font-mono">
                  <span className="font-bold" style={{ color: cfg.accent }}>{entry.total_xp.toLocaleString()} XP</span>
                  <span className="text-mid-gray">•</span>
                  <span className="text-mid-gray flex items-center gap-1">
                    <Flame size={12} className="text-orange-400" /> {entry.streak}d
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Rankings Table */}
      <div className="overflow-hidden rounded-xl border border-warm-white/[0.08] bg-black/30">
        <div className="grid grid-cols-[50px_1fr_90px_80px] gap-2 border-b border-warm-white/[0.06] px-4 py-2.5 bg-warm-white/[0.02]">
          <button onClick={() => toggleSort('rank')} className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-mid-gray hover:text-warm-white">
            Rank <SortIcon field="rank" />
          </button>
          <span className="text-[10px] font-bold uppercase tracking-wider text-mid-gray">Player</span>
          <button onClick={() => toggleSort('total_xp')} className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-mid-gray hover:text-warm-white text-right justify-end">
            XP <SortIcon field="total_xp" />
          </button>
          <button onClick={() => toggleSort('streak')} className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-mid-gray hover:text-warm-white text-right justify-end">
            Streak <SortIcon field="streak" />
          </button>
        </div>

        <div className="divide-y divide-warm-white/[0.03] max-h-[340px] overflow-y-auto scrollbar-hide">
          {filteredData.map((entry) => {
            const isTop3 = entry.rank <= 3;
            const isUser = entry.is_current_user;
            const rankColors = ['#c8a45e', '#c0c0c0', '#cd7f32'];

            return (
              <div
                key={entry.rank}
                className={`grid grid-cols-[50px_1fr_90px_80px] gap-2 items-center px-4 py-3 text-xs transition-colors ${
                  isUser ? 'bg-gold/[0.08] border-l-2 border-l-gold' : 'hover:bg-warm-white/[0.02]'
                }`}
              >
                <div>
                  {isTop3 ? (
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full font-mono text-[11px] font-bold"
                      style={{ backgroundColor: `${rankColors[entry.rank - 1]}20`, color: rankColors[entry.rank - 1], border: `1px solid ${rankColors[entry.rank - 1]}40` }}
                    >
                      {entry.rank}
                    </span>
                  ) : (
                    <span className="font-mono text-mid-gray pl-1">#{entry.rank}</span>
                  )}
                </div>
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="text-base">{entry.avatar}</span>
                  <div className="min-w-0">
                    <p className={`font-medium truncate ${isUser ? 'text-gold font-bold' : 'text-warm-white'}`}>
                      {entry.username}
                      {isUser && (
                        <span className="ml-1.5 text-[8px] uppercase tracking-widest bg-gold/20 text-gold px-1 rounded">You</span>
                      )}
                    </p>
                    <p className="text-[10px] text-mid-gray/50">Level {entry.level}</p>
                  </div>
                </div>
                <div className="text-right font-mono font-bold text-gold">
                  {entry.total_xp.toLocaleString()}
                </div>
                <div className="text-right font-mono flex items-center justify-end gap-1 text-mid-gray">
                  <Flame size={12} className={entry.streak > 0 ? 'text-amber-400' : 'text-zinc-600'} />
                  {entry.streak}d
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
