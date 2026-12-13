import { useId } from 'react';

/**
 * Built-in drawings used as the sample photos in Ticheze Malawi ("scene:lake"
 * and so on), so the demo needs no outside pictures.
 */
const W = 400;
const H = 300;

function sky(id: string, top: string, bottom: string) {
  return (
    <defs>
      <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor={top} />
        <stop offset="1" stopColor={bottom} />
      </linearGradient>
    </defs>
  );
}

const SCENES: Record<string, (id: string) => React.ReactNode> = {
  lake: (id) => (
    <>
      {sky(id, '#6fb7e8', '#f6d7a7')}
      <rect width={W} height={H} fill={`url(#${id})`} />
      <circle cx="300" cy="120" r="28" fill="#fff3c4" />
      <path d="M0 160 L70 128 L140 150 L210 120 L290 152 L400 132 L400 175 L0 175Z" fill="#3f6a6b" />
      <rect y="170" width={W} height="130" fill="#2f7fb0" />
      {[190, 210, 235, 262].map((y, i) => <path key={y} d={`M${30 + i * 40} ${y} h${90 - i * 10}`} stroke="#bfe3f5" strokeWidth="3" strokeLinecap="round" opacity=".7" />)}
      <path d="M150 230 q40 14 80 0 l-8 10 h-64z" fill="#3b2a1d" />
      <path d="M190 230 v-34 l22 26z" fill="#f2efe6" />
    </>
  ),
  sunset: (id) => (
    <>
      {sky(id, '#4b2a6b', '#f39a4a')}
      <rect width={W} height={H} fill={`url(#${id})`} />
      <circle cx="200" cy="170" r="46" fill="#ffd27a" />
      <rect y="180" width={W} height="120" fill="#5a3a5e" />
      {[195, 212, 232, 255].map((y, i) => <path key={y} d={`M${150 + i * 6} ${y} h${100 - i * 12}`} stroke="#ffcf80" strokeWidth="4" strokeLinecap="round" opacity=".8" />)}
      <path d="M40 180 q10 -60 18 -110 M58 70 q-30 0 -40 20 M58 70 q30 -4 40 16 M58 70 q-10 -24 -30 -28 M58 70 q16 -26 36 -24" stroke="#1d1228" strokeWidth="5" fill="none" strokeLinecap="round" />
    </>
  ),
  market: (id) => (
    <>
      {sky(id, '#f5d6a0', '#e9a861')}
      <rect width={W} height={H} fill={`url(#${id})`} />
      {[0, 1, 2, 3].map((i) => (
        <g key={i} transform={`translate(${i * 100} 40)`}>
          <path d="M8 40 L50 0 L92 40Z" fill={['#2dd4a7', '#f5b544', '#ff7a7a', '#7aa2f7'][i]} />
          <rect x="16" y="40" width="68" height="90" fill="#8a5a33" />
          <rect x="12" y="120" width="76" height="14" fill="#5b3a20" />
        </g>
      ))}
      {Array.from({ length: 14 }, (_, i) => <circle key={i} cx={30 + i * 26} cy={225 + (i % 2) * 14} r="16" fill={i % 3 ? '#e2412f' : '#f0b429'} />)}
      <rect y="250" width={W} height="50" fill="#7b4f2a" />
    </>
  ),
  maize: (id) => (
    <>
      {sky(id, '#8fd0f2', '#d9f0f7')}
      <rect width={W} height={H} fill={`url(#${id})`} />
      <circle cx="80" cy="60" r="24" fill="#fff6c9" />
      <rect y="150" width={W} height="150" fill="#6b4a2b" />
      {Array.from({ length: 16 }, (_, i) => (
        <g key={i} transform={`translate(${12 + i * 25} ${160 + (i % 3) * 8})`}>
          <path d="M0 120 V10" stroke="#3f8f3a" strokeWidth="4" />
          <path d="M0 60 q-18 -10 -22 -30 M0 80 q18 -10 22 -30 M0 40 q14 -8 16 -26" stroke="#57b04a" strokeWidth="4" fill="none" strokeLinecap="round" />
        </g>
      ))}
    </>
  ),
  tea: (id) => (
    <>
      {sky(id, '#a7d8ef', '#e8f6fb')}
      <rect width={W} height={H} fill={`url(#${id})`} />
      <path d="M0 120 Q100 70 200 110 T400 90 V300 H0Z" fill="#3e8e4f" />
      <path d="M0 180 Q120 130 240 170 T400 150 V300 H0Z" fill="#2f7a40" />
      {Array.from({ length: 9 }, (_, i) => <path key={i} d={`M-20 ${150 + i * 18} Q140 ${110 + i * 18} 420 ${150 + i * 16}`} stroke="#5fb36d" strokeWidth="5" fill="none" opacity=".6" />)}
    </>
  ),
  mountain: (id) => (
    <>
      {sky(id, '#7cc0ea', '#e3f3fb')}
      <rect width={W} height={H} fill={`url(#${id})`} />
      <path d="M0 190 L90 90 L150 140 L240 60 L330 150 L400 110 V300 H0Z" fill="#55707f" />
      <path d="M240 60 L265 85 L250 82 L240 92 L228 82 L215 86Z" fill="#f4f7fa" />
      <rect y="200" width={W} height="100" fill="#9bbf5a" />
      <g transform="translate(250 205)">
        <ellipse cx="30" cy="22" rx="30" ry="15" fill="#f4f4f4" />
        {[8, 18, 28, 38, 48].map((x) => <path key={x} d={`M${x} 9 v26`} stroke="#222" strokeWidth="4" />)}
        <path d="M54 14 l14 -14 l4 6 l-10 14z" fill="#f4f4f4" />
        {[10, 22, 40, 52].map((x) => <path key={x} d={`M${x} 34 v18`} stroke="#222" strokeWidth="4" />)}
      </g>
    </>
  ),
  city: (id) => (
    <>
      {sky(id, '#1f2b4d', '#e2875a')}
      <rect width={W} height={H} fill={`url(#${id})`} />
      {[[10, 120, 60], [80, 80, 50], [140, 140, 70], [220, 60, 55], [285, 110, 60], [350, 150, 50]].map(([x, y, w]) => (
        <g key={x}>
          <rect x={x} y={y} width={w} height={300 - y!} fill="#151b2b" />
          {Array.from({ length: Math.floor((300 - y!) / 22) }, (_, r) => <rect key={r} x={x! + 10} y={y! + 12 + r * 22} width={w! - 20} height="6" fill="#f5b544" opacity={r % 2 ? 0.9 : 0.35} />)}
        </g>
      ))}
    </>
  ),
  fish: (id) => (
    <>
      {sky(id, '#1b6f9c', '#0e3d5c')}
      <rect width={W} height={H} fill={`url(#${id})`} />
      {[[80, 90], [220, 70], [140, 170], [290, 160], [70, 240], [230, 245]].map(([x, y], i) => (
        <g key={i} transform={`translate(${x} ${y})`}>
          <ellipse cx="0" cy="0" rx="48" ry="18" fill={i % 2 ? '#c9d6de' : '#aab9c4'} />
          <path d="M44 0 l26 -16 v32z" fill="#93a5b2" />
          <circle cx="-30" cy="-4" r="4" fill="#0b1016" />
        </g>
      ))}
    </>
  ),
  school: (id) => (
    <>
      {sky(id, '#8ccbf0', '#e6f4fb')}
      <rect width={W} height={H} fill={`url(#${id})`} />
      <rect y="230" width={W} height="70" fill="#b98a4f" />
      <path d="M70 130 L200 70 L330 130Z" fill="#a33b2b" />
      <rect x="85" y="130" width="230" height="100" fill="#f1e4c8" />
      <rect x="185" y="175" width="30" height="55" fill="#5b3a20" />
      {[105, 145, 240, 280].map((x) => <rect key={x} x={x} y="150" width="24" height="24" fill="#6fb7e8" />)}
      <path d="M350 230 V90" stroke="#444" strokeWidth="4" />
      <rect x="352" y="92" width="36" height="8" fill="#111" />
      <rect x="352" y="100" width="36" height="8" fill="#ce1126" />
      <rect x="352" y="108" width="36" height="8" fill="#339e35" />
    </>
  ),
  football: (id) => (
    <>
      {sky(id, '#3e9a45', '#2c7a33')}
      <rect width={W} height={H} fill={`url(#${id})`} />
      {[0, 1, 2, 3, 4].map((i) => <rect key={i} x={i * 80} width="40" height={H} fill="#ffffff" opacity=".05" />)}
      <rect x="20" y="20" width="360" height="260" fill="none" stroke="#e8f5e9" strokeWidth="4" />
      <path d="M200 20 V280" stroke="#e8f5e9" strokeWidth="4" />
      <circle cx="200" cy="150" r="46" fill="none" stroke="#e8f5e9" strokeWidth="4" />
      <circle cx="250" cy="200" r="18" fill="#fff" />
      <path d="M250 188 l8 6 -3 10 h-10 l-3 -10z" fill="#222" />
    </>
  ),
};

export const SCENE_NAMES = Object.keys(SCENES);

export function Scene({ name, label }: { name: string; label: string }) {
  const draw = SCENES[name] ?? SCENES.lake!;
  const id = `scn${useId().replace(/:/g, '')}`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} preserveAspectRatio="xMidYMid slice" style={{ display: 'block', width: '100%', height: '100%' }}>
      {draw(id)}
    </svg>
  );
}

/** A post or story photo: an uploaded picture, or one of the built-in drawings. */
export function Photo({ src, label }: { src: string; label: string }) {
  if (src.startsWith('scene:')) return <Scene name={src.slice(6)} label={label} />;
  return <img src={src} alt={label} style={{ display: 'block', width: '100%', height: '100%', objectFit: 'cover' }} />;
}
