import React from 'react';
import { Card } from './Card';
import { Button } from './Button';
import { RefreshCcw, Map, AlertTriangle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export const CodeEditorFallback = () => (
  <Card className="p-8 flex flex-col items-center justify-center text-center space-y-4 bg-near-black/80 border-red-900/30">
    <AlertTriangle className="w-12 h-12 text-red-500" />
    <div>
      <h3 className="text-xl font-bold text-red-400">Code Editor Failed to Load</h3>
      <p className="text-mid-gray mt-2">The magical weave has tangled. We couldn't load the spell crafting interface.</p>
    </div>
    <Button 
      variant="secondary"
      onClick={() => window.location.reload()}
      className="mt-4 flex items-center gap-2"
    >
      <RefreshCcw className="w-4 h-4" />
      Reload Editor
    </Button>
  </Card>
);

export const BossBattleFallback = () => {
  const navigate = useNavigate();
  return (
    <Card className="p-8 flex flex-col items-center justify-center text-center space-y-4 bg-near-black/80 border-red-900/30 min-h-[400px]">
      <AlertTriangle className="w-16 h-16 text-red-500" />
      <div>
        <h3 className="text-2xl font-bold text-red-400">Boss Battle Encountered an Error</h3>
        <p className="text-mid-gray mt-2">The dark energy is too unstable. The battle cannot proceed.</p>
      </div>
      <Button 
        onClick={() => navigate('/world-map')}
        className="mt-4 flex items-center gap-2"
      >
        <Map className="w-4 h-4" />
        Return to World Map
      </Button>
    </Card>
  );
};

export const MentorFallback = () => (
  <Card className="p-6 flex flex-col items-center justify-center text-center space-y-3 bg-near-black/80 h-full border-warm-white/10">
    <AlertTriangle className="w-8 h-8 text-amber-500/70" />
    <div>
      <h3 className="text-lg font-bold text-warm-white/70">AI Mentor Unavailable</h3>
      <p className="text-sm text-mid-gray mt-1">Your guide is temporarily meditating in another realm.</p>
    </div>
  </Card>
);
