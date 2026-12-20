import m from "./crewCards.module.css";

function Activity({ role }: { role: number }) {
  switch (role) {
    case 0:
      return <>
        <path className={m.trace} pathLength="1" d="M17 33H31L44 19M31 33L44 47"/>
        {[[15,33],[46,17],[46,49]].map(([cx,cy],i)=>
          <circle key={i} className={m.pop} cx={cx} cy={cy} r="8" fill={["#bd9afa","#ffb16d","#74dca7"][i]}/>)}
      </>;
    case 1:
      return <>
        <path d="M15 45L29 29L48 18" strokeDasharray="2 6"/>
        <circle cx="15" cy="45" r="5" fill="#ffcf78"/>
        <g className={m.pin}>
          <path d="M48 35Q36 24 36 17a12 12 0 1 1 24 0Q60 24 48 35Z" fill="#ff876c"/>
          <circle cx="48" cy="17" r="4" fill="white" stroke="none"/>
        </g>
      </>;
    case 2:
      return <>
        <path d="M13 15H41M13 27H52M13 39H35M13 51H43" stroke="#9bcfe7"/>
        <g className={m.lens}>
          <circle cx="29" cy="28" r="14" fill="#ddf6ff"/>
          <path d="M39 39l10 10" strokeWidth="7"/>
          <path d="M22 27l5 5 9-10" stroke="#2282ba"/>
        </g>
      </>;
    case 3:
      return <>
        <rect x="3" y="9" width="58" height="46" rx="8" fill="#30284b" stroke="none"/>
        <circle cx="12" cy="17" r="2.5" fill="#ff9b81" stroke="none"/>
        <circle cx="20" cy="17" r="2.5" fill="#ffe082" stroke="none"/>
        <path className={m.trace} pathLength="1" d="M12 27H39M20 36H51M12 45H31" stroke="#8af9ca"/>
        <path className={m.cursor} d="M39 42v6" stroke="white"/>
      </>;
    case 4:
      return <>{[15,32,49].map(y=><g key={y}>
        <path d={`M32 ${y}h20`} stroke="#d7bbd4"/>
        <path className={m.tick} pathLength="1" d={`M10 ${y}l5 5 9-11`} stroke="#139962"/>
      </g>)}</>;
    case 5:
      return <>
        <rect x="14" y="10" width="36" height="45" rx="5" stroke="#ddac46" fill="#fff2c9"/>
        <path d="M23 22h17M23 32h11M23 42h17" stroke="#ddac46"/>
        <path className={m.scan} d="M6 15h52" stroke="#198470" strokeWidth="5"/>
      </>;
    case 6:
      return <>
        <path d="M10 33a22 22 0 0 1 44 0" stroke="#ccc0ff" strokeWidth="8"/>
        <path className={m.needle} d="M32 33L17 22"/>
        <circle cx="32" cy="33" r="5" fill="#7058cd"/>
        <path className={m.trace} pathLength="1" d="M21 48l8 7 13-12" stroke="#14946d"/>
      </>;
  }
}

export function CrewCardAction({ role }: { role: number }) {
  return <svg className={m.activity} viewBox="-12 -12 88 99" aria-hidden="true"
    fill="none" stroke="#392953" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9 -6H55Q70 -6 70 10V53Q70 68 55 68H51L58 81 34 68H9Q-6 68 -6 53V10Q-6 -6 9 -6Z"
      fill="white" stroke="none"/>
    <Activity role={role}/>
  </svg>;
}
