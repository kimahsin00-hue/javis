import React from 'react';

export function RadarLoader() {
  return (
    <div className="relative w-16 h-16 flex items-center justify-center">
      <div className="absolute w-full h-full border-2 border-cyan-500 rounded-full animate-radar-ping opacity-0"></div>
      <div className="absolute w-full h-full border-2 border-cyan-500 rounded-full animate-radar-ping opacity-0" style={{ animationDelay: '0.5s' }}></div>
      <div className="absolute w-full h-full border-2 border-cyan-500 rounded-full animate-radar-ping opacity-0" style={{ animationDelay: '1s' }}></div>
      <div className="w-2 h-2 bg-cyan-400 rounded-full hud-glow"></div>
    </div>
  );
}
