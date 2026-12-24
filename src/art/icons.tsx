const paths = {
  back: 'M15 5l-7 7 7 7',
  home: 'M4 11l8-7 8 7M6.5 9.5V20h11V9.5M10 20v-6h4v6',
  start: 'M5 4v6h6M5.5 10A7.5 7.5 0 1 1 5 14',
  clue: 'M4 16c3-6 5 4 8-2s4 3 8-3M4 20h9M15 6l4-3 2 3-4 3z',
  map: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14',
  sound: 'M4 10v4h4l5 4V6L8 10zM16 9q2.500 3 0 6M18.500 6.500q5 5.500 0 11',
  mute: 'M4 10v4h4l5 4V6L8 10zM16.500 9.500l5 5M21.500 9.500l-5 5',
  close: 'M6 6l12 12M18 6L6 18',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 20q1-6 8-6t8 6',
  copy: 'M9 8h11v12H9zM15 8V4H4v12h5',
  link: 'M10 14l4-4M8.500 11 6 13.500a3.500 3.500 0 0 0 5 5l2-2M15.500 13 18 10.500a3.500 3.500 0 0 0-5-5l-2 2',
} as const
export const Icon = ({ name }: { name: keyof typeof paths }) => (
  <svg viewBox="0 0 24 24" className="icon" aria-hidden="true"><path d={paths[name]} /></svg>
)
