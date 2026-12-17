// Bespoke cut lettering. All coordinates use the 70-unit cap height.
const face={
 N:'M0 70V0H18L43 36V0H62V70H45L19 34V70Z',
 A:'M-3 70L19 0H44L66 70H45L42 57H20L16 70ZM24 41H38L31 16Z',
 C:'M62 0H14L0 14V70H47L61 56V51H21V18H56Z',
 H:'M0 0H21V26H42V0H63V70H42V44H21V70H0Z',
 T:'M0 0H61V18H41V70H20V18H0Z',
 S:'M63 0H13L0 14V35L41 44V52H0V70H49L62 57V31L21 23V17H57Z',
 R:'M0 70V0H50L62 12V34L50 44L66 70H42L29 47H21V70ZM21 17V31H41V17Z',
 O:'M0 70V14L14 0H63V56L49 70ZM21 52H42V18H21Z',
 M:'M0 70V0H22L36 27L50 0H72V70H52V32L37 58H34L20 32V70Z'
}
export function wordmark(){
  const letters=[...'NACHTSTROM'].map((l,i)=>'<path fill="'+(i<5?'#f4fcff':'#ffce32')+'" transform="translate('+(i*68)+')" d="'+face[l]+'"/>').join('')
  return '<svg class="wordmark" aria-label="Nachtstrom" viewBox="0 0 710 86" fill-rule="evenodd"><g transform="translate(22 7) skewX(-15)">'+letters+'<path d="M288 78L328 26H317L351 -5L330 28H341Z" fill="#fffffe"/></g></svg>'
}

const paths={
  start:'M4 20L19 5M14 4h6v6M4 5l6 6M4 10V4h6M14 14l6 6M17 21l4-4M3 17l4 4',
  practice:'M12 1V6M12 18v5M1 12h5m12 0h5 M12 3a9 9 0 1 1 0 18 9 9 0 1 1 0-18M10 12a2 2 0 1 1 4 0 2 2 0 1 1-4 0',
  settings:'M2 5h4m4 0h12M6 3h4v4H6zM2 12h12m4 0h4m-8-2h4v4h-4zM2 19h6m4 0h10M8 17h4v4H8z',
  guide:'M3 4h6l3 2 3-2h6v15h-6l-3 2-3-2H3zM12 6v14',
  next:'M5 5l7 7-7 7m8-14 7 7-7 7',
  play:'M6 3l14 9-14 9z',
  pause:'M6 4h3v16H6zM15 4h3v16h-3z',
  close:'M4 4l16 16M20 4L4 20',
  credits:'M3 7l9-5 9 5v10l-9 5-9-5z M16 9l-4-2-4 2v6l4 2 4-2',
  shop:'M4 8h16l2 13H2zM8 8V6a4 4 0 0 1 8 0v2M12 11v7m-3.5-3.5h7',
  download:'M12 2v13m-5-5 5 5 5-5M4 15v6h16v-6',
  stats:'M4 20v-6h3v6zM11 20V9h3v11zM18 20V4h3v16z',
  back:'M21 12H3m8-8-8 8 8 8',
  reset:'M3 3v7h7M3 10a9 9 0 1 1 2 8',
  check:'M2 12l6 6L22 4',
  lock:'M4 10h16v11H4zM7 10V7a5 5 0 0 1 10 0v3M12 14v4',
  clock:'M12 3a9 9 0 1 1 0 18 9 9 0 1 1 0-18M12 6v6l4 2'
}
export const icon=name=>'<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[name]+'"/></svg>'
export const badge='<svg class="badge" viewBox="0 0 48 36" fill="currentColor"><path d="M0 32L14 4H24L10 32ZM15 32L29 4H39L25 32ZM30 32L42 8L47 18L40 32Z"/></svg>'
