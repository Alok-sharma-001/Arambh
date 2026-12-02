import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';

interface DeskLampProps {
  lampOn: boolean;
  onToggle: () => void;
}

/**
 * Interactive banker's desk lamp illustration for auth pages.
 * Keeps pointer events disabled across the decorative SVG and light cone
 * so form inputs are never obscured, while giving the pull string a generous hit target.
 */
export const DeskLamp: React.FC<DeskLampProps> = ({ lampOn, onToggle }) => {
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onToggle();
    }
  };

  return (
    <>
      <div className="relative flex-shrink-0 z-10 select-none pointer-events-none">
        <svg
          width="280"
          height="460"
          viewBox="0 0 280 460"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="pointer-events-none"
          style={{ overflow: 'visible' }}
        >
          <defs>
            <linearGradient id="brass" x1="0" y1="0" x2="280" y2="460" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#E6C687" />
              <stop offset="25%" stopColor="#F9E8C7" />
              <stop offset="50%" stopColor="#C59B4B" />
              <stop offset="75%" stopColor="#E6C687" />
              <stop offset="100%" stopColor="#8A6421" />
            </linearGradient>

            <linearGradient id="dark-metal" x1="0" y1="0" x2="280" y2="460" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#333336" />
              <stop offset="40%" stopColor="#1E1E20" />
              <stop offset="70%" stopColor="#121214" />
              <stop offset="100%" stopColor="#08080A" />
            </linearGradient>

            <radialGradient id="reflector-glow" cx="60%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FFF2E6" />
              <stop offset="40%" stopColor="#FFD9B3" />
              <stop offset="85%" stopColor="#D4A373" />
              <stop offset="100%" stopColor="#8A5A36" />
            </radialGradient>

            <linearGradient id="light-cone" x1="160" y1="130" x2="350" y2="400" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFE8DB" stopOpacity="0.4" />
              <stop offset="20%" stopColor="#FFE8DB" stopOpacity="0.25" />
              <stop offset="60%" stopColor="#FFE8DB" stopOpacity="0.08" />
              <stop offset="100%" stopColor="#FFE8DB" stopOpacity="0" />
            </linearGradient>

            <filter id="soft-glow" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="16" result="blur" />
            </filter>
          </defs>

          <AnimatePresence>
            {lampOn && (
              <motion.polygon
                points="160,130 550,220 550,480 100,480"
                fill="url(#light-cone)"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.6 }}
                filter="url(#soft-glow)"
                className="pointer-events-none"
                style={{ mixBlendMode: 'screen', pointerEvents: 'none' }}
              />
            )}
          </AnimatePresence>

          <g id="lamp-base">
            <path d="M 60 435 Q 125 425 190 435 L 195 442 Q 125 450 55 442 Z" fill="#0A0A0B" />
            <path d="M 62 430 Q 125 418 188 430 L 191 436 Q 125 444 59 436 Z" fill="url(#brass)" stroke="#6E5019" strokeWidth="0.5" />
            <path d="M 80 422 Q 125 414 170 422 L 175 428 Q 125 434 75 428 Z" fill="url(#dark-metal)" />
            <path d="M 80 422 Q 125 414 170 422" stroke="url(#brass)" strokeWidth="1" fill="none" />
          </g>

          <g id="lower-arm">
            <circle cx="125" cy="414" r="9" fill="url(#brass)" stroke="#6E5019" strokeWidth="0.5" />
            <circle cx="125" cy="414" r="4" fill="#1E1E20" />
            <line x1="125" y1="414" x2="110" y2="220" stroke="url(#dark-metal)" strokeWidth="8" strokeLinecap="round" />
            <line x1="123" y1="414" x2="108" y2="220" stroke="url(#brass)" strokeWidth="1.5" strokeOpacity="0.4" />
          </g>

          <g id="middle-hinge">
            <circle cx="110" cy="220" r="8" fill="url(#brass)" stroke="#6E5019" strokeWidth="0.5" />
            <circle cx="110" cy="220" r="3" fill="#121214" />
          </g>

          <path d="M 110 220 Q 125 150 168 132" fill="none" stroke="url(#dark-metal)" strokeWidth="6.5" strokeLinecap="round" />
          <path d="M 111 220 Q 126 150 169 132" fill="none" stroke="url(#brass)" strokeWidth="1.5" strokeOpacity="0.4" />

          <circle cx="168" cy="132" r="6" fill="url(#brass)" stroke="#6E5019" strokeWidth="0.5" />

          <motion.g
            role="button"
            tabIndex={0}
            aria-label={lampOn ? 'Turn off lamp and hide form' : 'Turn on lamp and show form'}
            className="cursor-pointer pointer-events-auto focus:outline-none"
            style={{ pointerEvents: 'auto' }}
            onClick={onToggle}
            onKeyDown={handleKeyDown}
            whileHover={{ y: 6 }}
            transition={{ type: 'spring', stiffness: 350, damping: 12 }}
          >
            {/* Generous invisible hit area so pulling the string is always responsive */}
            <rect x="128" y="135" width="44" height="140" fill="transparent" />
            <line x1="150" y1="140" x2="150" y2="240" stroke="#71717A" strokeWidth="1.2" strokeDasharray="3,3" />
            <rect x="146.5" y="240" width="7" height="18" rx="2" fill="url(#brass)" stroke="#6E5019" strokeWidth="0.5" />
            <circle cx="150" cy="258" r="2.5" fill="url(#brass)" />
          </motion.g>

          <g id="lamp-shade">
            <path
              d="M 132 125 Q 170 100 208 125 L 218 142 Q 170 148 122 142 Z"
              fill={lampOn ? 'url(#reflector-glow)' : '#33241B'}
              stroke={lampOn ? '#FFD4B2' : '#22150E'}
              strokeWidth="0.5"
            />
            <circle
              cx="170"
              cy="125"
              r="10"
              fill={lampOn ? '#FFFFFF' : '#333335'}
              style={{
                filter: lampOn ? 'drop-shadow(0 0 12px #FFE8DB)' : 'none',
              }}
            />
            <path
              d="M 125 125 Q 170 85 215 125 L 225 136 Q 170 142 115 136 Z"
              fill="url(#dark-metal)"
              stroke="#0A0A0C"
              strokeWidth="1"
            />
            <path d="M 115 136 Q 170 142 225 136" stroke="url(#brass)" strokeWidth="1.8" fill="none" />
          </g>
        </svg>
      </div>

      <AnimatePresence>
        {lampOn && (
          <motion.div
            className="absolute inset-0 pointer-events-none z-0"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.8 }}
          >
            <div
              className="absolute w-[80vw] h-[80vh] rounded-full blur-[120px]"
              style={{
                left: '10%',
                top: '10%',
                background: 'radial-gradient(circle at 30% 30%, rgba(255,232,219,0.08) 0%, transparent 70%)',
              }}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
