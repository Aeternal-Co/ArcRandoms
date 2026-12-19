export function Landscape() {
  return (
    <svg
      className="landscape"
      viewBox="0 0 960 600"
      role="img"
      aria-label="Original illustration of an abandoned industrial outpost under an orbital arc"
    >
      <defs>
        <linearGradient id="sky" x2="0" y2="1">
          <stop stopColor="#394e4a" />
          <stop offset=".65" stopColor="#929889" />
          <stop offset="1" stopColor="#a7a08b" />
        </linearGradient>
        <linearGradient id="ground" x2="0" y2="1">
          <stop stopColor="#485248" />
          <stop offset="1" stopColor="#151d1c" />
        </linearGradient>
        <radialGradient id="sun">
          <stop stopColor="#e6e0b5" stopOpacity=".8" />
          <stop offset="1" stopColor="#d4d4ad" stopOpacity="0" />
        </radialGradient>
        <filter id="grain">
          <feTurbulence baseFrequency=".65" numOctaves="3" seed="13" type="fractalNoise" />
          <feColorMatrix type="saturate" values="0" />
          <feComponentTransfer>
            <feFuncA type="linear" slope=".15" />
          </feComponentTransfer>
          <feBlend in="SourceGraphic" mode="soft-light" />
        </filter>
      </defs>
      <g filter="url(#grain)">
        <path fill="url(#sky)" d="M0 0h960v600H0z" />
        <circle cx="650" cy="225" r="210" fill="url(#sun)" />
        <path
          d="M480 480C420 230 620-90 1080 25"
          fill="none"
          stroke="#c6c6ae"
          strokeWidth="18"
          opacity=".38"
        />
        <path
          d="M485 480C425 230 620-90 1080 25"
          fill="none"
          stroke="#394640"
          strokeWidth="3"
          opacity=".5"
        />
        <path
          d="M0 410 80 368 150 390 263 300 363 365 450 340 533 390 610 363 720 380 850 320 960 360V600H0"
          fill="#657267"
        />
        <path
          d="m0 455 106-20 115 34 145-45 135 24 165-35 120 24 174-55v218H0"
          fill="url(#ground)"
        />
        <g fill="#303c37">
          <path d="M560 360h155v100H560zM578 339h103v22H578zM585 329h88v10h-88z" />
          <path d="M720 395h90v75h-90zM745 373h35v23h-35zM800 366h9v62h-9z" />
          <path d="m377 393 100-35 58 28v90H377z" />
          <path d="M618 230h9v112h-9zM615 219h16v12h-16z" />
        </g>
        <g stroke="#808b75" strokeWidth="2" opacity=".5">
          <path d="M577 380h112M577 396h112M577 412h112M736 411h55M397 407h60M397 423h60" />
        </g>
        <path d="m646 460 63 140H501l75-140z" fill="#8a8b71" opacity=".25" />
        <path d="m623 470 3 19m5 15 3 22m7 25 5 25" stroke="#b0ad86" strokeWidth="3" opacity=".5" />
        <g fill="#1e2925">
          <path d="M135 390h19v150h-19zM107 421h75v13h-75zM141 390l-19-15 5-4 20 14z" />
          <path d="m838 398 5 4 8 132h-21zM825 416h39v8h-39z" />
          <path d="m0 522 105-25 75 26 93-4 63 81H0zM960 480l-94 43-90 6-50 71h234z" />
        </g>
        <g transform="translate(453 446)" fill="#182320">
          <circle cx="0" cy="-11" r="7" />
          <path d="m-9-3 16-2 8 25-10 5 2 31-6 2-7-29-5 27-6-1 5-35-6-13z" />
          <path d="m-10 1-8 4-1 20 8 1z" fill="#5f6b54" />
          <path d="m13 9 16 23-5 3-17-21z" />
        </g>
        <g fill="#c9c7a1" opacity=".65">
          <path d="m706 175 21-5-15 9zM733 190l13-4-10 7z" />
          <circle cx="691" cy="209" r="1.4" />
        </g>
      </g>
    </svg>
  );
}
