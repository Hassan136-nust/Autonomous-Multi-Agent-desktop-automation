import s from "./tools.module.css";

// The viewBox matches one cell of the character sheet. The tools sit over
// the props in the illustration, leaving the face and silhouette visible.
function Checklist({ verify = false }: { verify?: boolean }) {
  return (
    <g transform={verify ? "translate(3 0)" : "rotate(-6 48 76)"}>
      <rect x="24" y="55" width="49" height="39" rx="5" fill="#b47747" />
      <rect x="26" y="56" width="45" height="35" rx="4" fill="#fffaf1" />
      <rect x="40" y="53" width="17" height="6" rx="3" fill="#9489a7" />
      {[0, 1, 2].map(i => (
        <g key={i} transform={`translate(31 ${65 + i * 10})`}>
          <path d="M0 0l2 2 4-5" stroke="#0a9976" strokeWidth="2.3" fill="none"
            className={s.tick} data-row={i} />
          <path d="M10 0h23" stroke="#dcd6e8" strokeWidth="3" />
          <path d="M10 0h23" stroke="#7251a2" strokeWidth="3" pathLength="1"
            className={verify ? undefined : s.ink} data-row={i} />
        </g>
      ))}
      {verify ? (
        <g className={s.stamp}>
          <circle cx="72" cy="79" r="16" fill="#16ab82" stroke="#e1fff0" strokeWidth="3" />
          <path d="M64 79l6 6 10-12" stroke="white" strokeWidth="4" fill="none" />
        </g>
      ) : (
        <g className={s.pencil}>
          <g transform="rotate(42)">
            <rect x="-4" y="-35" width="8" height="28" rx="1" fill="#d47c21" />
            <path d="M-2-33V-8" stroke="#ffd45b" strokeWidth="4" />
            <path d="M-4-7H4L0 0Z" fill="#e4ab70" />
            <path d="M-2-3H2L0 0Z" fill="#332243" />
            <rect x="-4" y="-39" width="8" height="8" rx="2" fill="#fa749c" />
            <path d="M-4-31H4" stroke="#eee8ff" strokeWidth="3" />
          </g>
          <circle cx="15" cy="-8" r="7.5" fill="#ffaf7b" stroke="#ed8c58" />
        </g>
      )}
    </g>
  );
}

function Laptop() {
  return (
    <g>
      <rect x="24" y="54" width="56" height="36" rx="5" fill="#2d2449" stroke="#bcb1dc" strokeWidth="2" />
      <path d="M22 90h60" stroke="#8f87aa" strokeWidth="4" />
      <path d="m38 62-4 3 4 3m4 0h5" stroke="#c5a3ff" strokeWidth="2" fill="none" />
      {["#7ff6d4", "#ffc780", "#7ff6d4"].map((color, i) => (
        <path key={color + i} d={["M51 65h20","M40 73h24","M34 81h19"][i]}
          pathLength="1" strokeWidth="3" stroke={color} className={s.code}
          data-row={i} />
      ))}
      <ellipse className={s.hand} cx="23" cy="79" rx="8" ry="7" fill="#76ddab" stroke="#45b886" />
      <ellipse className={s.hand} cx="81" cy="79" rx="8" ry="7" fill="#76ddab" stroke="#45b886" />
    </g>
  );
}

function Tool({ index }: { index: number }) {
  switch (index) {
    case 0:
      return <g fill="#734ac1">{[7, 14, 23, 13, 19, 8].map((height, i) =>
        <rect key={i} x={75 + i * 5} y={54 - height / 2} rx="2" width="3.5" height={height}
          className={s.wave} style={{ animationDelay: `${-i * .13}s` }} />
      )}</g>;
    case 1: return <Checklist />;
    case 2:
      return <g>
        <g className={s.document}>
          <rect x="36" y="57" width="49" height="35" rx="4" fill="#fcfbff" stroke="#8780d7" strokeWidth="2" />
          <path d="M43 64h32M43 71h22M43 78h32M43 85h13" stroke="#8f91bd" strokeWidth="3" />
          <path className={s.read} d="M38 62h44" stroke="#2ca9f3" strokeWidth="4" />
        </g>
      </g>;
    case 3: return <Laptop />;
    case 4:
      return <g>{[0, 1, 2, 3].map(i =>
        <circle key={i} className={s.fizz} cx={i % 2 ? 21 : 14} cy="36" r={3 + i % 3}
          fill="#b477ed" stroke="#fff" strokeWidth="1.5" style={{ animationDelay: `${-.45 * i}s` }} />
      )}</g>;
    case 5:
      return <g transform="translate(0 -5)">
        <path d="M67 63v-5a5 5 0 0 1 10 0v5" stroke="#fff" strokeWidth="3" fill="none" />
        <rect x="64" y="63" width="16" height="13" rx="3" fill="white" />
        <path d="M72 68v4" stroke="#52417c" strokeWidth="3" />
        <path className={s.scan} d="M50 50h44" stroke="#72ffe4" strokeWidth="3" />
      </g>;
    case 6:
      return <g stroke="#169d9b" strokeWidth="3">{[0, 1, 2].map(i =>
        <path key={i} d={`M8 ${50 + i * 10}h19`} className={s.speed} style={{ animationDelay: `${-.24 * i}s` }} />
      )}</g>;
    case 7: return <Checklist verify />;
  }
}

export function AgentTools({ index }: { index: number }) {
  return <svg className={s.tools} viewBox="0 0 100 100" aria-hidden="true"
    strokeLinecap="round" strokeLinejoin="round"><Tool index={index} /></svg>;
}
