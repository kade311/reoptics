import type { Db } from './db.ts'
import { saveSettings, type Settings } from './settings.ts'
import { slugify } from './app.ts'

// Izmišljena radnja, brendovi i cijene, samo za demonstraciju.
const settings: Settings = {
  shopName: 'ReOptics',
  city: 'Sarajevo',
  address: 'Ulica primjera 12',
  phone: '+387 33 000 000',
  email: 'info@primjer.ba',
  instagram: '',
  facebook: '',
  accent: '#0B6B4F',
  about: 'U radnji pregledamo vid, pomažemo oko izbora okvira i u vlastitoj radionici ugrađujemo stakla.\n\nAko već imate nalaz, ponesite ga. Ako nemate, zakažite kontrolu vida i nalaz dobijate isti dan.',
  deliveryFee: 900,
  freeDeliveryFrom: 15000,
  hours: [
    { open: '09:00', close: '19:00' }, { open: '09:00', close: '19:00' }, { open: '09:00', close: '19:00' },
    { open: '09:00', close: '19:00' }, { open: '09:00', close: '19:00' }, { open: '09:00', close: '15:00' }, null,
  ],
  closedDates: ['2027-01-01', '2027-01-02', '2027-03-01', '2027-05-01', '2027-05-02'],
  lensTypes: [
    { id: 'jednojacinska', name: 'Jednojačinska', desc: 'Jedna dioptrija za daljinu ili za blizinu.', price: 6000 },
    { id: 'radna', name: 'Za rad na računaru', desc: 'Oštra slika od ekrana do papira na stolu.', price: 16000 },
    { id: 'progresivna', name: 'Progresivna', desc: 'Daljina, ekran i čitanje u jednim naočalama.', price: 32000 },
  ],
  lensIndexes: [
    { id: 'standard', name: 'Standardna 1.5', desc: 'Dobar izbor do otprilike ±2,00.', price: 0 },
    { id: 'tanka', name: 'Tanka 1.6', desc: 'Primjetno tanja, za srednje dioptrije.', price: 6000 },
    { id: 'ultratanka', name: 'Ultratanka 1.67', desc: 'Za jače dioptrije, od otprilike ±4,00.', price: 13000 },
  ],
  lensCoatings: [
    { id: 'antirefleks', name: 'Antirefleks', desc: 'Manje odsjaja noću i pred ekranom.', price: 3000 },
    { id: 'plavo', name: 'Filter plave svjetlosti', desc: 'Blago žućkast sloj koji ublažava plavi dio svjetla ekrana.', price: 4000 },
    { id: 'fotohromatska', name: 'Fotohromatska', desc: 'Potamne na suncu, u prostoru se izbistre.', price: 9000 },
  ],
}

type V = [name: string, color: string, stock: number, extra?: { color2?: string; pattern?: string; tint?: string }]
const C = {
  crna: (n: number): V => ['Crna', '#1B1C1F', n],
  kornjaca: (n: number): V => ['Kornjačevina', '#A9642A', n, { color2: '#3A1D0E', pattern: 'kornjaca' }],
  med: (n: number): V => ['Med', '#D9973F', n, { color2: '#8A4B14', pattern: 'kornjaca' }],
  kristal: (n: number): V => ['Kristal', '#C9D6D6', n, { pattern: 'prozirna' }],
  dim: (n: number): V => ['Dimno siva', '#6F7B83', n, { pattern: 'prozirna' }],
  roza: (n: number): V => ['Pudrasto roza', '#DDA29B', n, { pattern: 'prozirna' }],
  petrol: (n: number): V => ['Petrol', '#1F5C66', n],
  bordo: (n: number): V => ['Bordo', '#6E1F2F', n],
  maslina: (n: number): V => ['Maslina', '#5D6238', n],
  prelaz: (n: number): V => ['Smeđi prelaz', '#4A2A1A', n, { color2: '#D8A878', pattern: 'prelaz' }],
  zlatna: (n: number): V => ['Zlatna', '#C79A4B', n],
  srebrna: (n: number): V => ['Srebrna', '#A9B0B5', n],
  grafit: (n: number): V => ['Grafit', '#3C4146', n],
  plava: (n: number): V => ['Plava', '#2B4C9B', n],
  crvena: (n: number): V => ['Crvena', '#C63A34', n],
}
const sun = ([n, c, s, x]: V, tint: string, suffix: string): V => [`${n}, ${suffix}`, c, s, { ...x, tint }]

interface P {
  name: string; brand: string; cat: 'okviri' | 'suncane' | 'sociva' | 'oprema'; g?: string; shape?: string; mat?: string
  size?: [number, number, number]; price: number; old?: number; d: string; attrs?: object; f?: boolean; v: V[]
}
const products: P[] = [
  { name: 'Una', brand: 'Drina Studio', cat: 'okviri', g: 'zenske', shape: 'macka', mat: 'Acetat', size: [53, 17, 140], price: 18900, f: true, d: 'Blago podignut vanjski rub i puna linija na vrhu. Lagan okvir za svaki dan.', v: [C.kornjaca(4), C.crna(6), C.bordo(2)] },
  { name: 'Miljacka', brand: 'Drina Studio', cat: 'okviri', shape: 'panto', mat: 'Acetat', size: [48, 21, 145], price: 17900, f: true, d: 'Klasičan panto oblik s mostom u obliku ključaonice. Dobro prima i jače dioptrije jer su stakla manja.', v: [C.med(5), C.kristal(3), C.petrol(4)] },
  { name: 'Igman', brand: 'Nord', cat: 'okviri', g: 'muske', shape: 'pravougaone', mat: 'Acetat', size: [55, 17, 145], price: 15900, f: true, d: 'Ravne linije i mat završna obrada. Širi okvir za šira lica.', v: [C.crna(8), C.dim(3), C.maslina(4)] },
  { name: 'Fibula', brand: 'Atelje 9', cat: 'okviri', shape: 'okrugle', mat: 'Metal', size: [49, 21, 145], price: 21900, f: true, d: 'Tanak metalni okvir s podesivim nosačima. Teži manje od 15 grama bez stakala.', v: [C.zlatna(5), C.srebrna(4), C.grafit(3)] },
  { name: 'Trebević', brand: 'Nord', cat: 'okviri', g: 'muske', shape: 'trapez', mat: 'Acetat', size: [52, 19, 145], price: 16900, d: 'Trapezni oblik koji stoji većini lica. Ojačane šarke.', v: [C.kornjaca(5), C.crna(5), C.plava(2)] },
  { name: 'Neretva', brand: 'Atelje 9', cat: 'okviri', g: 'zenske', shape: 'geometrijske', mat: 'Metal', size: [51, 19, 140], price: 22900, d: 'Šest blagih uglova umjesto kruga. Tanka linija koja ne prekriva obrve.', v: [C.zlatna(4), C.bordo(2)] },
  { name: 'Skenderija', brand: 'Drina Studio', cat: 'okviri', shape: 'browline', mat: 'Acetat i metal', size: [51, 20, 145], price: 19900, old: 23900, f: true, d: 'Naglašena gornja linija od acetata i tanak metalni donji rub.', v: [C.crna(3), C.kornjaca(4)] },
  { name: 'Lana', brand: 'Drina Studio', cat: 'okviri', g: 'zenske', shape: 'kvadratne', mat: 'Acetat', size: [54, 17, 140], price: 18900, d: 'Veliki kvadratni okvir s prozirnim acetatom, lagan izgled i pored veličine.', v: [C.roza(4), C.kristal(5), C.prelaz(2)] },
  { name: 'Prokoško', brand: 'Nord', cat: 'okviri', shape: 'panto', mat: 'Titanij', size: [47, 22, 145], price: 28900, d: 'Titanij bez nikla, pogodan za osjetljivu kožu. Savija se i vraća u oblik.', v: [C.grafit(3), C.zlatna(2)] },
  { name: 'Bjelašnica', brand: 'Nord', cat: 'okviri', g: 'muske', shape: 'pravougaone', mat: 'Titanij', size: [54, 18, 145], price: 27900, d: 'Uzak pravougaoni okvir za posao. Nosači se podešavaju u radnji.', v: [C.grafit(4), C.srebrna(3)] },
  { name: 'Pčelica', brand: 'Mali Vid', cat: 'okviri', g: 'djecije', shape: 'okrugle', mat: 'Fleksibilna plastika', size: [42, 16, 125], price: 9900, d: 'Savitljiv okvir bez metalnih dijelova, za uzrast od 5 do 8 godina.', v: [C.crvena(5), C.plava(6), C.petrol(3)] },
  { name: 'Vjeverica', brand: 'Mali Vid', cat: 'okviri', g: 'djecije', shape: 'trapez', mat: 'Fleksibilna plastika', size: [45, 16, 130], price: 9900, d: 'Za uzrast od 8 do 12 godina. Uz okvir ide traka protiv spadanja.', v: [C.plava(4), C.roza(4), C.crna(5)] },
  { name: 'Jadran', brand: 'Atelje 9', cat: 'suncane', shape: 'pilot', mat: 'Metal', size: [58, 15, 140], price: 19900, f: true, d: 'Pilot oblik s dvostrukim mostom. UV400 zaštita, kategorija filtera 3.', v: [sun(C.zlatna(6), '#4F6B4A', 'zelena stakla'), sun(C.grafit(4), '#3A3F45', 'siva stakla')] },
  { name: 'Buna', brand: 'Drina Studio', cat: 'suncane', g: 'zenske', shape: 'macka', mat: 'Acetat', size: [55, 17, 140], price: 17900, f: true, d: 'Izraženiji podignuti rub nego kod dioptrijskih modela. UV400, kategorija 3.', v: [sun(C.crna(5), '#2B2D31', 'siva stakla'), sun(C.prelaz(3), '#7A4A2B', 'smeđa stakla')] },
  { name: 'Stolac', brand: 'Nord', cat: 'suncane', shape: 'trapez', mat: 'Acetat', size: [52, 20, 145], price: 16900, f: true, d: 'Polarizovana stakla smanjuju odsjaj s ceste i vode. UV400, kategorija 3.', attrs: { polarizovane: 'da' }, v: [sun(C.kornjaca(6), '#5B3B23', 'smeđa stakla'), sun(C.crna(7), '#26282C', 'siva stakla')] },
  { name: 'Hutovo', brand: 'Atelje 9', cat: 'suncane', shape: 'okrugle', mat: 'Metal', size: [50, 21, 145], price: 18900, old: 22900, d: 'Okrugla stakla u tankom okviru. UV400, kategorija 2, za promjenjivo vrijeme.', v: [sun(C.zlatna(4), '#8A5A33', 'smeđa stakla'), sun(C.srebrna(3), '#51708C', 'plava stakla')] },
  { name: 'Kravica', brand: 'Drina Studio', cat: 'suncane', g: 'zenske', shape: 'kvadratne', mat: 'Acetat', size: [57, 17, 140], price: 18900, d: 'Velika stakla koja dobro zaklanjaju oči i sa strane. UV400, kategorija 3.', v: [sun(C.med(4), '#6B4326', 'smeđa stakla'), sun(C.bordo(2), '#4A2B35', 'bordo stakla')] },
  { name: 'Rakovica', brand: 'Mali Vid', cat: 'suncane', g: 'djecije', shape: 'trapez', mat: 'Fleksibilna plastika', size: [44, 16, 125], price: 5900, d: 'Dječije sunčane naočale s pravom UV400 zaštitom i savitljivim drškama.', v: [sun(C.crvena(8), '#3A3F45', 'siva stakla'), sun(C.plava(6), '#3A3F45', 'siva stakla')] },
  { name: 'Dnevna 30', brand: 'Aqua Vid', cat: 'sociva', price: 3900, d: 'Jednodnevna sočiva, novi par svako jutro, bez tečnosti i kutijice. U kutiji je 30 sočiva iste dioptrije.', attrs: { bc: '8.6', dia: '14.2', pack: 30, period: 'Jednodnevna', powerMin: -10, powerMax: 6 }, v: [['30 komada', '#7CC3D8', 40]] },
  { name: 'Mjesečna 6', brand: 'Aqua Vid', cat: 'sociva', price: 5900, d: 'Silikon-hidrogel koji propušta više kisika. Jedno sočivo traje do 30 dana. U kutiji je 6 sočiva iste dioptrije.', attrs: { bc: '8.6', dia: '14.0', pack: 6, period: 'Mjesečna', powerMin: -12, powerMax: 8 }, v: [['6 komada', '#5E8FD0', 35]] },
  { name: 'Sedmična 12', brand: 'Aqua Vid', cat: 'sociva', price: 5400, d: 'Mijenjaju se svake dvije sedmice. U kutiji je 12 sočiva iste dioptrije.', attrs: { bc: '8.5', dia: '14.2', pack: 12, period: 'Dvosedmična', powerMin: -9, powerMax: 6 }, v: [['12 komada', '#8E9FD9', 22]] },
  { name: 'Tečnost za sočiva 360 ml', brand: 'Aqua Vid', cat: 'oprema', price: 1690, d: 'Čisti, ispira i čuva meka kontaktna sočiva. Uz bočicu ide kutijica.', attrs: { art: 'bocica' }, v: [['360 ml', '#79BFD1', 30]] },
  { name: 'Sprej i krpica', brand: 'Atelje 9', cat: 'oprema', price: 1290, d: 'Sprej bez alkohola i krpica od mikrofibera. Bezbjedno za sve slojeve na staklima.', attrs: { art: 'sprej' }, v: [['Set', '#5FA58B', 45]] },
  { name: 'Tvrda futrola', brand: 'Drina Studio', cat: 'oprema', price: 2490, d: 'Čvrsta futrola s mekom postavom, za okvire do širine 150 mm.', attrs: { art: 'futrola' }, v: [['Maslina', '#5D6238', 12], ['Konjak', '#A5622F', 9], ['Crna', '#24262A', 15]] },
  { name: 'Lančić za naočale', brand: 'Atelje 9', cat: 'oprema', price: 2900, d: 'Naočale su uvijek pri ruci. Silikonske petlje odgovaraju većini drški.', attrs: { art: 'lancic' }, v: [['Zlatni', '#C79A4B', 14], ['Srebrni', '#A9B0B5', 10]] },
]

const services: [name: string, summary: string, description: string, duration: number, price: number, bookable: boolean][] = [
  ['Kontrola vida', 'Određivanje dioptrije i nalaz isti dan.', 'Mjerimo dioptriju za daljinu i blizinu, astigmatizam i razmak zjenica. Nalaz je vaš i možete ga koristiti gdje god želite. Ako nosite kontaktna sočiva, skinite ih bar dva sata prije dolaska.', 30, 3000, true],
  ['Dječija kontrola vida', 'Za djecu od 4 godine, uz roditelja.', 'Pregled traje duže da dijete ima vremena da se opusti. Za djecu koja još ne znaju slova koristimo tablice sa sličicama. Ponesite ranije nalaze ako ih imate.', 45, 3000, true],
  ['Prilagodba kontaktnih sočiva', 'Izbor sočiva i obuka za stavljanje.', 'Mjerimo oko, biramo probna sočiva i vježbamo stavljanje i skidanje dok ne ide bez pomoći. Kontrola nakon sedam dana je uključena u cijenu.', 60, 5000, true],
  ['Savjetovanje za okvir', 'Pomoć pri izboru okvira i stakala.', 'Dođite s nalazom ili bez njega. Pogledaćemo oblik lica, dioptriju i način na koji koristite naočale, pa suziti izbor na nekoliko okvira.', 30, 0, true],
  ['Popravka i podešavanje', 'Šarke, nosači, vijci i ispravljanje okvira.', 'Sitne popravke radimo dok čekate, bez zakazivanja. Za lemljenje i zamjenu dijelova javimo cijenu prije nego što počnemo.', 15, 1000, false],
  ['Ugradnja stakala u vaš okvir', 'Nova stakla u okvir koji već imate.', 'Prvo provjeravamo može li okvir podnijeti ugradnju. Cijena je za rad, stakla se biraju posebno.', 30, 2500, false],
]

export async function seedIfEmpty(db: Db) {
  await db.tx(async (q) => {
    await q.query('select pg_advisory_xact_lock(727002)')
    if ((await q.query("select 1 from settings where key = 'shop'")).length) return
    await saveSettings(q, settings)
    for (const p of products) {
      const [r] = await q.query(
        `insert into products (slug, name, brand, category, gender, shape, material, lens_width, bridge, temple, price, old_price, description, attrs, featured)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::jsonb,$15) returning id`,
        [slugify(`${p.brand} ${p.name}`), p.name, p.brand, p.cat, p.g ?? 'unisex', p.shape ?? null, p.mat ?? null, ...(p.size ?? [null, null, null]),
          p.price, p.old ?? null, p.d, JSON.stringify(p.attrs ?? {}), p.f ?? false])
      for (const [i, [name, color, stock, x]] of p.v.entries())
        await q.query('insert into variants (product_id, name, color, color2, pattern, tint, stock, sort) values ($1,$2,$3,$4,$5,$6,$7,$8)',
          [r.id, name, color, x?.color2 ?? null, x?.pattern ?? 'puna', x?.tint ?? null, stock, i])
    }
    for (const [i, s] of services.entries())
      await q.query('insert into services (slug, name, summary, description, duration, price, bookable, sort) values ($1,$2,$3,$4,$5,$6,$7,$8)',
        [slugify(s[0]), ...s, i])
    console.log('Upisani demo podaci.')
  })
}
