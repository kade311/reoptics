/** Nacrtana lica za probu bez fotografije. Mjere su u milimetrima, sredina između zjenica je (0, 0). */
export const FACES = [
  { id: 'a', name: 'Lice 1', skin: '#E9BE9F', shade: '#D49E7C', hair: '#3B2720', lip: '#B9685C', long: true },
  { id: 'b', name: 'Lice 2', skin: '#F0CDB2', shade: '#DBAC8B', hair: '#8A5A34', lip: '#B9796A', long: false },
  { id: 'c', name: 'Lice 3', skin: '#9C6A4A', shade: '#80523A', hair: '#1C1615', lip: '#7E4238', long: false },
] as const
export type FaceId = (typeof FACES)[number]['id']

export function Face({ id }: { id: string }) {
  const f = FACES.find((x) => x.id === id) ?? FACES[0]
  return (
    <g>
      {f.long && <path d="M-83 95C-96 30 -92 -40 -70 -72C-45 -106 45 -106 70 -72C92 -40 96 30 83 95C76 118 50 118 46 96L-46 96C-50 118 -76 118 -83 95Z" fill={f.hair} />}
      <path d="M-27 70L-27 116C-40 128 -96 130 -112 168L112 168C96 130 40 128 27 116L27 70Z" fill={f.skin} />
      <path d="M-27 84C-14 104 14 104 27 84L27 104C12 118 -12 118 -27 104Z" fill={f.shade} opacity=".75" />
      <path d="M-112 168C-98 136 -60 130 -38 122C-20 146 20 146 38 122C60 130 98 136 112 168Z" fill="#F7FAF9" />
      {!f.long && [1, -1].map((m) => <g key={m} transform={`scale(${m} 1)`}><path d="M68 -4C80 -14 86 -2 82 12C79 26 72 30 67 26Z" fill={f.skin} /><path d="M71 3C77 -2 79 5 76 13" fill="none" stroke={f.shade} strokeWidth="1.6" /></g>)}
      <path d="M-70 -20C-72 -70 -40 -88 0 -88C40 -88 72 -70 70 -20C71 20 62 54 38 78C22 94 -22 94 -38 78C-62 54 -71 20 -70 -20Z" fill={f.skin} />
      {f.long
        ? <path d="M-74 14C-80 -48 -62 -96 0 -96C62 -96 80 -48 74 14C68 -14 62 -38 34 -60C10 -52 -34 -50 -56 -34C-66 -22 -70 -6 -74 14Z" fill={f.hair} />
        : <path d="M-73 -8C-84 -60 -62 -102 -4 -102C58 -104 84 -62 73 -8C69 -24 66 -38 58 -50C36 -52 -4 -48 -30 -62C-44 -56 -60 -44 -64 -32C-68 -24 -70 -16 -73 -8Z" fill={f.hair} />}
      {[1, -1].map((m) => (
        <g key={m} transform={`scale(${m} 1)`}>
          <path d="M16 -20C24 -27 40 -28 49 -19C40 -23 26 -22 16 -20Z" fill={f.hair} stroke={f.hair} strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M17 2C23 -8 40 -9 47 0C40 8 24 9 17 2Z" fill="#fff" />
          <circle cx="31.5" cy="-.4" r="6.3" fill={f.id === 'b' ? '#4E7C74' : '#5A3A22'} /><circle cx="31.5" cy="-.4" r="3" fill="#120d0b" /><circle cx="33.6" cy="-2.6" r="1.3" fill="#fff" />
          <path d="M16 2.4C23 -9.5 41 -10 48.5 -.5" fill="none" stroke={f.hair} strokeWidth="1.8" strokeLinecap="round" />
        </g>
      ))}
      <path d="M-5 6C-6 20 -14 30 -11 35C-7 40 7 40 11 35" fill="none" stroke={f.shade} strokeWidth="2" strokeLinecap="round" />
      <path d="M-22 56C-12 50 -5 50 0 53C5 50 12 50 22 56C12 68 -12 68 -22 56Z" fill={f.lip} /><path d="M-22 56C-10 58 10 58 22 56" fill="none" stroke="#000" strokeOpacity=".25" strokeWidth="1.1" />
    </g>
  )
}
