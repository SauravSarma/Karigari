import { useState } from 'react';
import type { ModelType } from '../lib/types.ts';

interface ProductMediaProps {
  src: string;
  alt: string;
  modelType: ModelType;
  className?: string;
}

function ArchitecturalIllustration({ modelType, label }: { modelType: ModelType; label: string }) {
  return (
    <div
      className="w-full h-full flex flex-col items-center justify-center bg-mineral text-ink p-8 select-none"
      role="img"
      aria-label={label}
    >
      <svg
        viewBox="0 0 220 180"
        className="w-40 h-32 text-accent/85"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Minimalist brass-edged plinth line */}
        <line x1="24" y1="148" x2="196" y2="148" stroke="#9C7A3C" strokeWidth="1.2" />
        <line x1="40" y1="154" x2="180" y2="154" stroke="#C5B69C" strokeWidth="1" />

        {modelType === 'arch' && (
          <g>
            {/* Slip-cast basalt arch sculpture */}
            <path
              d="M58 148V86C58 55.6243 81.2812 31 110 31C138.719 31 162 55.6243 162 86V148H134V88C134 73.0883 123.255 61 110 61C96.7452 61 86 73.0883 86 88V148H58Z"
              fill="#2B2E33"
            />
            <path
              d="M110 31C138.719 31 162 55.6243 162 86V148H148V86C148 63 131 45 110 45V31Z"
              fill="#3F444C"
              opacity="0.55"
            />
          </g>
        )}

        {modelType === 'vase' && (
          <path
            d="M92 42H128L122 58C136 68 144 88 139 116L128 148H92L81 116C76 88 84 68 98 58L92 42Z"
            fill="#C7C5BE"
            stroke="#5A5A5E"
            strokeWidth="1.2"
          />
        )}

        {modelType === 'lamp' && (
          <g>
            <path d="M72 44H148L158 92H62L72 44Z" fill="#DFD9CC" stroke="#6E6E73" strokeWidth="1.2" />
            <rect x="98" y="92" width="24" height="12" fill="#A88A52" />
            <path d="M96 104H124L134 148H86L96 104Z" fill="#322C26" />
          </g>
        )}

        {modelType === 'throw' && (
          <g>
            <rect x="46" y="92" width="128" height="28" rx="6" fill="#2A3C52" />
            <rect x="52" y="120" width="116" height="26" rx="5" fill="#1F3044" />
            <line x1="46" y1="106" x2="174" y2="106" stroke="#EAE6DC" strokeWidth="2" strokeDasharray="8 6" />
          </g>
        )}

        {modelType === 'carafe' && (
          <g>
            <path d="M92 50H120L128 148H84L92 50Z" fill="#7D8FA6" opacity="0.5" stroke="#2D4059" strokeWidth="1.2" />
            <rect x="138" y="110" width="24" height="38" fill="#7D8FA6" opacity="0.45" stroke="#2D4059" strokeWidth="1.2" />
          </g>
        )}

        {modelType === 'bowl' && (
          <path d="M48 92C48 128 76 148 110 148C144 148 172 128 172 92H48Z" fill="#4A3628" />
        )}
      </svg>
      <span className="mt-3 text-xs tracking-wide text-ink-muted font-mono">
        Studio Edition · AR Ready
      </span>
    </div>
  );
}

export function ProductMedia({ src, alt, modelType, className = '' }: ProductMediaProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div className={`overflow-hidden ${className}`}>
        <ArchitecturalIllustration modelType={modelType} label={alt} />
      </div>
    );
  }

  return (
    <div className={`overflow-hidden bg-mineral ${className}`}>
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
      />
    </div>
  );
}
