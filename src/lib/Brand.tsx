/** The Tempo wordmark and the 16px icons the site draws, in currentColor. */

import type { ComponentProps } from 'react'

/** The wordmark's drawing: five letters on a 3478 × 773 box. */
export const wordmark = {
  viewBox: '0 0 3478 773',
  width: 3478,
  height: 773,
  paths: [
    'M258 761 447 181H677L730 11H53L0 181H243L53 761Z',
    'M1021 761 1066 618H787L838 456H1111L1157 315H885L936 154H1217L1263 11H779L535 761Z',
    'M1241 761 1409 251H1411L1406 761H1527L1860 257H1863L1701 761H1905L2149 11H1851L1586 416L1595 11H1323L1078 761Z',
    'M2378 150H2417Q2478 150 2501 173.5Q2524 197 2511 255Q2496 322 2450.5 357Q2405 392 2331 392H2299ZM2180 761 2255 529H2322Q2427 529 2513 495Q2599 461 2655 398.5Q2711 336 2725 253Q2738 178 2710.5 123.5Q2683 69 2620.5 40Q2558 11 2468 11H2219L1975 761Z',
    'M3473 341Q3488 241 3457 163.5Q3426 86 3355 43Q3284 0 3183 0H3181Q3068 0 2967.5 57Q2867 114 2799.5 213Q2732 312 2714 433Q2700 530 2732.5 607.5Q2765 685 2836 729Q2907 773 3005 773H3007Q3122 773 3222 715.5Q3322 658 3388.5 559Q3455 460 3473 341ZM2925 448Q2940 361 2975 290.5Q3010 220 3056.5 179.5Q3103 139 3152 139H3154Q3218 139 3246.5 188.5Q3275 238 3262 326Q3246 417 3212 487.5Q3178 558 3131.5 596.5Q3085 635 3034 635H3032Q2967 635 2938.5 585Q2910 535 2925 448Z',
  ],
} as const

/** The Tempo wordmark, hidden from screen readers: its link carries the name. */
export function Wordmark(props: ComponentProps<'svg'>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={wordmark.viewBox}
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {wordmark.paths.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  )
}

function Icon({ d, ...props }: ComponentProps<'svg'> & { d: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 16 16"
      width="16"
      height="16"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
      className="icon"
      {...props}
    >
      <path d={d} />
    </svg>
  )
}

/** An arrow up and to the right, after a link that leaves the site. */
export function ArrowUpRight(props: ComponentProps<'svg'>) {
  return (
    <Icon
      d="M4.234 11.624C3.893 11.283 3.893 11.23 4.234 10.889L9.701 5.422L10.063 5.173C10.157 5.109 10.145 5.08 10.033 5.101L9.601 5.181L6.667 5.181C6.185 5.181 6.147 5.144 6.147 4.661L6.147 4.514C6.147 4.031 6.185 3.994 6.667 3.994L11.182 3.994C11.578 3.994 11.776 3.994 11.899 4.117C12.022 4.24 12.022 4.438 12.022 4.834L12.022 9.317C12.022 9.8 11.984 9.837 11.502 9.837L11.292 9.837C10.81 9.837 10.772 9.8 10.772 9.317L10.772 6.414L10.852 5.982C10.873 5.871 10.844 5.859 10.78 5.952L10.532 6.315L5.096 11.751C4.754 12.092 4.701 12.092 4.36 11.751L4.234 11.624Z"
      {...props}
    />
  )
}

/** A chevron after a link that stays on the site. */
export function ChevronRight(props: ComponentProps<'svg'>) {
  return (
    <Icon
      d="M6.294 4.492C6.635 4.151 6.689 4.151 7.03 4.492L9.944 7.406C10.224 7.686 10.364 7.826 10.364 8C10.364 8.174 10.224 8.314 9.944 8.594L7.03 11.508C6.689 11.849 6.635 11.849 6.294 11.508L5.892 11.106C5.551 10.765 5.551 10.712 5.892 10.37L8.263 8L5.892 5.63C5.551 5.288 5.551 5.235 5.892 4.894L6.294 4.492Z"
      {...props}
    />
  )
}

/** A magnifier, at the start of the search box. */
export function SearchIcon(props: ComponentProps<'svg'>) {
  return (
    <Icon
      d="M12 7.5C12 8.523 11.659 9.466 11.084 10.222L13.063 12.201C13.404 12.543 13.404 12.596 13.063 12.937L12.937 13.063C12.596 13.404 12.543 13.404 12.201 13.063L10.222 11.084C9.466 11.659 8.523 12 7.5 12C5.015 12 3 9.985 3 7.5C3 5.015 5.015 3 7.5 3C9.985 3 12 5.015 12 7.5ZM10.75 7.5C10.75 5.671 9.295 4.188 7.5 4.188C5.705 4.188 4.25 5.671 4.25 7.5C4.25 9.329 5.705 10.812 7.5 10.812C9.295 10.812 10.75 9.329 10.75 7.5Z"
      {...props}
    />
  )
}
