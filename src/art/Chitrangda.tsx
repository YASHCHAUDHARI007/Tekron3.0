// Original character art: Chitrangda, the Tekron crew lead. Layered SVG, idle motion is CSS (transform/opacity only).
const OUT = '#0a0c28'
const SKIN = '#c98d63'
const SKIN_SH = '#a56f49'
const HAIR = '#171021'
const NAVY = '#1b2370'
const NAVY_HI = '#2b36a0'
const BRASS = '#f2c14e'
const BRASS_DK = '#b8892c'
const CYAN = '#5ce1ff'

function Hand({ flip = false }: { flip?: boolean }) {
  return (
    <g transform={flip ? 'scale(-1 1)' : undefined}>
      <path d="M-13 6 C-17 -8 -15 -26 -10 -34 C-6 -40 0 -38 0 -30 L2 -40 C4 -46 11 -44 10 -37 L11 -30 C13 -34 19 -32 17 -25 L16 -12 C20 -4 14 12 4 14 C-4 15 -11 12 -13 6Z" fill={SKIN} stroke={SKIN_SH} strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M-4 -26 L-4 -8 M5 -30 L5 -10 M12 -22 L11 -8" stroke={SKIN_SH} strokeWidth="1.4" strokeLinecap="round" opacity=".6" />
    </g>
  )
}

export default function Chitrangda({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 360 760" className={`chit ${className}`} role="img" aria-label="Chitrangda, the Tekron crew lead, holding a holo-tablet" style={{ overflow: 'visible' }}>
      <defs>
        <linearGradient id="ch-jacket" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={NAVY_HI} />
          <stop offset=".55" stopColor={NAVY} />
          <stop offset="1" stopColor="#141a55" />
        </linearGradient>
        <linearGradient id="ch-brass" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffe08a" />
          <stop offset="1" stopColor={BRASS_DK} />
        </linearGradient>
        <linearGradient id="ch-skin" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#d9a074" />
          <stop offset="1" stopColor={SKIN} />
        </linearGradient>
        <linearGradient id="ch-hair" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#35264a" />
          <stop offset=".5" stopColor={HAIR} />
          <stop offset="1" stopColor="#0c0814" />
        </linearGradient>
        <linearGradient id="ch-screen" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#bff4ff" />
          <stop offset="1" stopColor="#2a8fc0" />
        </linearGradient>
        <radialGradient id="ch-holo" cx=".5" cy=".5" r=".5">
          <stop offset="0" stopColor={CYAN} stopOpacity=".55" />
          <stop offset="1" stopColor={CYAN} stopOpacity="0" />
        </radialGradient>
        <radialGradient id="ch-shadow" cx=".5" cy=".5" r=".5">
          <stop offset="0" stopColor="#000" stopOpacity=".5" />
          <stop offset="1" stopColor="#000" stopOpacity="0" />
        </radialGradient>
      </defs>

      <ellipse cx="180" cy="742" rx="120" ry="14" fill="url(#ch-shadow)" />

      <g className="chit-breathe">
        {/* ponytail behind the shoulder */}
        <g className="chit-sway">
          <path d="M214 84 C262 96 280 150 268 214 C262 250 270 286 262 318 C250 300 246 270 250 236 C236 200 214 150 206 104Z" fill="url(#ch-hair)" stroke={OUT} strokeWidth="2" strokeLinejoin="round" />
          <path d="M246 128 C262 170 262 230 256 290" stroke="#4a3862" strokeWidth="3" fill="none" strokeLinecap="round" opacity=".7" />
          <circle cx="226" cy="88" r="7" fill="url(#ch-brass)" stroke={BRASS_DK} strokeWidth="1.5" />
        </g>
        <path d="M142 64 C138 40 170 30 190 34 C220 38 232 62 224 100 L136 100Z" fill="url(#ch-hair)" />

        {/* legs */}
        <path d="M124 468 L178 468 C178 560 176 640 174 698 L136 698 C134 640 128 560 124 468Z" fill="#14184a" stroke={OUT} strokeWidth="2" strokeLinejoin="round" />
        <path d="M182 468 L236 468 C232 560 226 640 224 698 L186 698 C184 640 182 560 182 468Z" fill="#14184a" stroke={OUT} strokeWidth="2" strokeLinejoin="round" />
        <path d="M150 480 C150 560 150 640 146 696 M210 480 C210 560 210 640 214 696" stroke="#232a74" strokeWidth="3" fill="none" strokeLinecap="round" opacity=".7" />
        <path d="M136 690 L174 690 M186 690 L224 690" stroke="url(#ch-brass)" strokeWidth="4" strokeLinecap="round" />
        {/* sneakers */}
        <path d="M134 696 L176 696 L180 722 C181 732 170 737 148 737 C126 737 112 731 112 722 C112 712 122 700 134 696Z" fill="#efe9de" stroke={OUT} strokeWidth="2" strokeLinejoin="round" />
        <path d="M112 722 C112 731 126 737 148 737 C170 737 181 732 180 722 L112 722Z" fill="#cfc6b6" />
        <path d="M112 716 C112 706 122 700 134 696 L146 712 C132 716 122 718 112 716Z" fill="url(#ch-brass)" opacity=".95" />
        <path d="M226 696 L184 696 L180 722 C179 732 190 737 212 737 C234 737 248 731 248 722 C248 712 238 700 226 696Z" fill="#efe9de" stroke={OUT} strokeWidth="2" strokeLinejoin="round" />
        <path d="M248 722 C248 731 234 737 212 737 C190 737 179 732 180 722 L248 722Z" fill="#cfc6b6" />
        <path d="M248 716 C248 706 238 700 226 696 L214 712 C228 716 238 718 248 716Z" fill="url(#ch-brass)" opacity=".95" />

        {/* far arm: relaxed, holds the tablet */}
        <path d="M236 220 Q 268 262 262 322" stroke={OUT} strokeWidth="35" strokeLinecap="round" fill="none" />
        <path d="M236 220 Q 268 262 262 322" stroke="url(#ch-jacket)" strokeWidth="31" strokeLinecap="round" fill="none" />

        {/* long jacket */}
        <path d="M118 214 C118 198 142 194 162 190 L198 190 C218 194 242 198 242 214 L236 330 C238 384 250 432 262 484 L98 484 C110 432 122 384 124 330Z" fill="url(#ch-jacket)" stroke={OUT} strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M118 214 C118 200 130 196 142 194 C132 240 130 290 130 340 C128 400 118 450 104 484 L98 484 C110 432 122 384 124 330Z" fill="#2b36a0" opacity=".45" />
        {/* cream inner top and V neck */}
        <path d="M164 190 L180 238 L196 190 Z" fill="#efe6d8" stroke={OUT} strokeWidth="1.6" strokeLinejoin="round" />
        {/* mandarin collar */}
        <path d="M156 190 C158 178 166 174 170 178 L182 240 L168 214Z" fill={NAVY} stroke={OUT} strokeWidth="1.8" strokeLinejoin="round" />
        <path d="M204 190 C202 178 194 174 190 178 L178 240 L192 214Z" fill="#202a85" stroke={OUT} strokeWidth="1.8" strokeLinejoin="round" />
        <path d="M158 188 C160 180 166 177 170 180 M202 188 C200 180 194 177 190 180" stroke="url(#ch-brass)" strokeWidth="2.5" fill="none" strokeLinecap="round" />
        {/* placket with brass trim and buttons */}
        <path d="M180 238 L180 484" stroke={OUT} strokeWidth="2" />
        <path d="M174 240 L174 484 M186 240 L186 484" stroke="url(#ch-brass)" strokeWidth="2.4" />
        <path d="M176 244 L176 484 M184 244 L184 484" stroke={BRASS_DK} strokeWidth="1" strokeDasharray="2 5" opacity=".8" />
        {[262, 298, 334, 370, 406].map((y) => (
          <g key={y}>
            <circle cx="180" cy={y} r="5" fill="url(#ch-brass)" stroke={BRASS_DK} strokeWidth="1.4" />
            <circle cx="178.5" cy={y - 1.5} r="1.4" fill="#fff" opacity=".8" />
          </g>
        ))}
        {/* hem embroidery */}
        <path d="M100 470 L260 470" stroke="url(#ch-brass)" strokeWidth="5" strokeLinecap="round" />
        <path d="M104 470 L256 470" stroke={NAVY} strokeWidth="1.5" strokeDasharray="6 5" />
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
          <path key={i} d={`M${112 + i * 19} 478 l5 -5 l5 5 l-5 5Z`} fill={i % 2 ? CYAN : BRASS} opacity=".85" />
        ))}
        {/* side seams + cyan lining at the slit */}
        <path d="M124 340 C122 400 112 440 102 478 M236 340 C238 400 248 440 258 478" stroke="#0e1244" strokeWidth="2" fill="none" opacity=".7" />
        <path d="M252 440 L262 484 L246 484Z" fill={CYAN} opacity=".5" />
        {/* chest emblem */}
        <circle cx="146" cy="262" r="12" fill="#10133a" stroke="url(#ch-brass)" strokeWidth="2" />
        <path d="M139 257 L153 257 M146 257 L146 270" stroke={BRASS} strokeWidth="3" strokeLinecap="round" />
        <path d="M118 214 C130 204 150 200 164 194" stroke={CYAN} strokeWidth="1.6" fill="none" opacity=".6" strokeLinecap="round" />

        {/* neck + head */}
        <path d="M166 160 L166 200 C170 214 190 214 194 200 L194 160Z" fill={SKIN_SH} stroke={OUT} strokeWidth="1.8" />
        <path d="M166 200 C172 210 188 210 194 200 L194 188 C186 196 174 196 166 188Z" fill="#8a583a" opacity=".55" />
        <ellipse cx="139" cy="116" rx="7" ry="12" fill={SKIN} stroke={SKIN_SH} strokeWidth="1.6" />
        <ellipse cx="221" cy="116" rx="7" ry="12" fill={SKIN} stroke={SKIN_SH} strokeWidth="1.6" />
        <path d="M180 54 C152 54 138 82 138 112 C138 146 156 172 180 174 C204 172 222 146 222 112 C222 82 208 54 180 54Z" fill="url(#ch-skin)" stroke={SKIN_SH} strokeWidth="1.8" />
        <path d="M222 112 C222 146 204 172 180 174 C198 160 208 138 208 108 C208 84 200 64 188 56 C212 62 224 86 222 112Z" fill={SKIN_SH} opacity=".22" />
        {/* hair front: sleek side part, swept to the left */}
        <path d="M134 118 C128 70 150 40 184 40 C214 40 232 68 226 118 C222 96 214 78 202 70 C186 82 156 84 140 100 C138 106 136 112 134 118Z" fill="url(#ch-hair)" stroke={OUT} strokeWidth="2" strokeLinejoin="round" />
        <path d="M196 44 C176 56 154 76 142 100" stroke="#54406e" strokeWidth="3" fill="none" strokeLinecap="round" opacity=".8" />
        <path d="M206 50 C196 62 184 70 170 80" stroke="#54406e" strokeWidth="2" fill="none" strokeLinecap="round" opacity=".6" />
        {/* brows */}
        <path d="M151 100 C158 94 168 94 174 98 M186 98 C192 94 202 94 209 100" stroke="#241830" strokeWidth="3.4" fill="none" strokeLinecap="round" />
        {/* eyes */}
        {[162, 198].map((x) => (
          <g key={x}>
            <path d={`M${x - 13} 112 C${x - 7} 103 ${x + 7} 103 ${x + 13} 112 C${x + 7} 120 ${x - 7} 120 ${x - 13} 112Z`} fill="#fbf7f2" stroke={OUT} strokeWidth="1.2" />
            <circle cx={x} cy="111.5" r="6.2" fill="#3a2316" />
            <circle cx={x} cy="111.5" r="3" fill="#120a08" />
            <circle cx={x - 2} cy="109" r="1.7" fill="#fff" />
            <path d={`M${x - 14} 112 C${x - 8} 102 ${x + 8} 102 ${x + 14} 112`} stroke={OUT} strokeWidth="2.4" fill="none" strokeLinecap="round" />
            <path d={`M${x - 14} 112 l-3 -2 M${x + 14} 112 l3 -2`} stroke={OUT} strokeWidth="1.6" strokeLinecap="round" />
            <path className="chit-lid" d={`M${x - 14} 111 C${x - 8} 100 ${x + 8} 100 ${x + 14} 111 C${x + 8} 118 ${x - 8} 118 ${x - 14} 111Z`} fill={SKIN} stroke={OUT} strokeWidth="1.4" />
          </g>
        ))}
        {/* nose, bindi, cheeks, smile */}
        <path d="M178 120 C176 130 174 136 178 140 C182 142 186 140 186 138" stroke={SKIN_SH} strokeWidth="1.8" fill="none" strokeLinecap="round" />
        <circle cx="180" cy="88" r="2.6" fill="#b3263f" />
        <ellipse cx="152" cy="140" rx="10" ry="6" fill="#d9707a" opacity=".22" />
        <ellipse cx="208" cy="140" rx="10" ry="6" fill="#d9707a" opacity=".22" />
        <path d="M164 150 C172 160 188 160 196 150 C190 154 170 154 164 150Z" fill="#fbf7f2" opacity=".0" />
        <path d="M164 150 C172 162 188 162 196 150 C188 155 172 155 164 150Z" fill="#a8434a" stroke="#7d2c36" strokeWidth="1.4" strokeLinejoin="round" />
        <path d="M168 152 C174 156 186 156 192 152" stroke="#fbf7f2" strokeWidth="2.4" fill="none" strokeLinecap="round" opacity=".85" />
        {/* earpiece with a mic boom */}
        <rect x="132" y="108" width="9" height="16" rx="4.5" fill="url(#ch-brass)" stroke={BRASS_DK} strokeWidth="1.2" />
        <circle cx="136.5" cy="113" r="1.8" fill={CYAN} className="chit-led" />
        <path d="M134 124 C130 140 140 156 156 160" stroke="#2a2f60" strokeWidth="2.2" fill="none" strokeLinecap="round" />
        <circle cx="158" cy="160" r="3.2" fill="url(#ch-brass)" stroke={BRASS_DK} strokeWidth="1" />
        <path d="M118 214 C130 204 150 200 164 194" stroke="none" />
        {/* earring */}
        <circle cx="222" cy="130" r="3.4" fill="url(#ch-brass)" />

        {/* near arm: open-palm gesture, forearm rotates at the elbow */}
        <path d="M124 218 Q 94 262 90 322" stroke={OUT} strokeWidth="35" strokeLinecap="round" fill="none" />
        <path d="M124 218 Q 94 262 90 322" stroke="url(#ch-jacket)" strokeWidth="31" strokeLinecap="round" fill="none" />
        <g className="chit-gesture">
          <path d="M90 322 L66 262" stroke={OUT} strokeWidth="31" strokeLinecap="round" />
          <path d="M90 322 L66 262" stroke="url(#ch-jacket)" strokeWidth="27" strokeLinecap="round" />
          <path d="M72 280 L86 288" stroke="url(#ch-brass)" strokeWidth="9" strokeLinecap="round" />
          <g transform="translate(60 246) rotate(-22)">
            <Hand />
          </g>
        </g>
        <circle cx="90" cy="322" r="15" fill="url(#ch-jacket)" />

        {/* holo-tablet on the other hand */}
        <g className="chit-holo">
          <ellipse cx="232" cy="250" rx="46" ry="14" fill="url(#ch-holo)" />
          <path d="M214 248 L232 226 L250 248 L232 258Z" fill="none" stroke={CYAN} strokeWidth="1.6" opacity=".9" />
          <circle cx="232" cy="236" r="3" fill="#fff" />
          <path d="M206 262 L258 262" stroke={CYAN} strokeWidth="1.2" strokeDasharray="3 4" opacity=".7" />
        </g>
        <g transform="translate(232 322) rotate(-10)">
          <rect x="-30" y="-44" width="60" height="84" rx="7" fill="#0c1038" stroke="url(#ch-brass)" strokeWidth="3" />
          <rect x="-25" y="-39" width="50" height="74" rx="4" fill="url(#ch-screen)" />
          <path d="M-18 -26 L10 -26 M-18 -16 L18 -16 M-18 -6 L4 -6" stroke="#0b3a5c" strokeWidth="3" strokeLinecap="round" opacity=".7" />
          <rect x="-18" y="6" width="36" height="20" rx="3" fill="#0b3a5c" opacity=".35" />
          <path d="M-25 -39 L25 -39 L25 -20 L-25 -2Z" fill="#fff" opacity=".18" />
        </g>
        <g transform="translate(210 352) rotate(-18)">
          <Hand flip />
        </g>
        <path d="M254 330 C246 346 232 354 214 356" stroke={OUT} strokeWidth="26" strokeLinecap="round" fill="none" />
        <path d="M254 330 C246 346 232 354 214 356" stroke="url(#ch-jacket)" strokeWidth="22" strokeLinecap="round" fill="none" />
        <path d="M222 354 L232 352" stroke="url(#ch-brass)" strokeWidth="8" strokeLinecap="round" />
        <circle cx="262" cy="322" r="15" fill="url(#ch-jacket)" />
        <g transform="translate(206 352) rotate(-18)">
          <ellipse cx="0" cy="-2" rx="9" ry="7" fill={SKIN} stroke={SKIN_SH} strokeWidth="1.4" />
        </g>
      </g>
    </svg>
  )
}
