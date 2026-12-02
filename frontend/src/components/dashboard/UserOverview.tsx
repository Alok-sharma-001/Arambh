import React, { useState } from 'react';
import { Card } from '../ui/Card';
import { ProgressBar } from '../ui/ProgressBar';
import { Badge } from '../ui/Badge';
import { Award, Zap, Shield } from 'lucide-react';
import { FloatingXP } from '../ui/FloatingXP';
import { motion } from 'framer-motion';

import { useProgressionStore } from '../../store/progressionStore';
import { useAuthStore } from '../../store/authStore';

export const UserOverview: React.FC = () => {
  const { stats, gainXP, isLoading } = useProgressionStore();
  const { user } = useAuthStore();
  const [xpTrigger, setXpTrigger] = useState(0);

  const level = stats?.current_level || 1;
  const xp = stats?.total_xp || 0;
  
  // Since we changed XP logic to cumulative (Level N requires N*500), let's calculate progress:
  // e.g. Level 1 needs 500. Level 2 needs 1000.
  // xp for current level is xp % 500
  // next level requires 500.
  const currentLevelXp = xp % 500;
  const xpNeeded = 500;
  const progress = (currentLevelXp / xpNeeded) * 100;

  const handleGainXP = async () => {
    setXpTrigger(prev => prev + 1);
    await gainXP(50, 'Manual Click');
  };

  if (isLoading || !stats) {
    return <Card className="p-8 h-48 animate-pulse bg-[#0A0A0A]" />;
  }

  return (
    <Card className="p-6 md:p-8 flex flex-col md:flex-row items-center md:items-start gap-6 bg-[#0A0A0A] border-warm-white/[0.06] shadow-2xl relative overflow-hidden group">
      {/* Dynamic background glow */}
      <div className="absolute top-0 right-0 w-64 h-64 bg-game-purple/10 blur-[100px] rounded-full pointer-events-none group-hover:bg-game-purple/20 transition-colors duration-700" />
      
      <div className="relative">
        <motion.button 
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          onClick={handleGainXP}
          className="w-24 h-24 md:w-32 md:h-32 rounded-2xl bg-gradient-to-br from-[#13131A] to-[#181820] p-1 shadow-2xl shadow-game-purple/50 cursor-pointer relative z-10 border-2 border-warm-white/[0.06] hover:border-game-purple transition-colors"
        >
          <div className="w-full h-full bg-[#0A0A0A] rounded-xl flex items-center justify-center overflow-hidden relative">
            <img 
              src={user?.avatar_url || `https://api.dicebear.com/7.x/bottts/svg?seed=hero&backgroundColor=transparent`} 
              alt={user?.username || 'Avatar'} 
              referrerPolicy="no-referrer"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).src = `https://api.dicebear.com/7.x/bottts/svg?seed=hero&backgroundColor=transparent`;
              }}
              className="w-full h-full object-cover"
            />
          </div>
          <FloatingXP amount={50} triggerKey={xpTrigger} />
        </motion.button>
        <div className="absolute -bottom-3 -right-3 z-20">
          <Badge variant="warning" size="md" icon={<Award className="w-4 h-4" />} className="shadow-lg">
            Lv {level}
          </Badge>
        </div>
      </div>

      <div className="flex-1 text-center md:text-left w-full mt-2 md:mt-0 relative z-10">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
          <div>
            <h2 className="text-2xl md:text-3xl font-extrabold text-white flex items-center gap-2 justify-center md:justify-start">
              {user?.username || 'Player'}
              <Shield className="w-5 h-5 text-amber-400" />
            </h2>
            <div className="flex gap-2 items-center justify-center md:justify-start mt-1">
              <p className="text-game-purple font-bold uppercase tracking-widest text-xs">
                {stats.rank}
              </p>
              <span className="text-slate-600">•</span>
              <p className="text-slate-400 font-medium text-xs">
                {stats.player_class || 'Unclassed'}
              </p>
            </div>
          </div>
          <div className="flex gap-2 justify-center md:justify-end">
            <Badge variant="purple" icon={<Zap className="w-3 h-3" />}>{stats.streak_days} Day Streak</Badge>
          </div>
        </div>

        <div className="bg-[#111111]/80 p-5 rounded-2xl border border-warm-white/[0.06] mt-4 md:mt-6 shadow-inner relative overflow-hidden">
          <div className="absolute top-0 right-0 w-32 h-32 bg-amber-500/5 blur-[50px] rounded-full pointer-events-none" />
          <div className="flex justify-between items-end mb-3 relative z-10">
            <span className="text-sm font-bold text-slate-200">Level {level} Progress</span>
            <span className="text-xs font-bold text-amber-400">{currentLevelXp} / {xpNeeded} XP</span>
          </div>
          <ProgressBar progress={progress} color="bg-gradient-to-r from-amber-500 to-yellow-400" height="h-3" className="relative z-10" />
          <p className="text-xs text-slate-400 mt-3 font-medium relative z-10">
            Earn <strong className="text-white">{xpNeeded - currentLevelXp}</strong> more XP to reach Level {level + 1}
          </p>
        </div>
      </div>
    </Card>
  );
};
