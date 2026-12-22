# Web shop za optičku radnju

Prodavnica okvira, sunčanih naočala, kontaktnih sočiva i opreme, sa zakazivanjem kontrole vida i administracijom.

| Dio | Folder | Gdje radi |
| --- | --- | --- |
| Frontend (React, Vite) | `frontend` | Cloudflare Workers |
| Backend (Node, Hono) | `backend` | Render |
| Baza (Postgres) | `backend/migrations` | Neon |

## Pokretanje na računaru

Neon nije potreban za probu: bez `DATABASE_URL` backend koristi ugrađeni Postgres u folderu `backend/.localdb`. Potreban je Node 22.22 ili noviji.

U prvom terminalu:

```powershell
cd backend
npm install
npm run dev
```

U drugom terminalu:

```powershell
cd frontend
npm install
npm run dev
```

- Sajt: http://localhost:5173
- Administracija: http://localhost:5173/admin, e-mail `admin@reoptics.ba`, lozinka `demo-lokalno` (važi samo lokalno)

Za povratak na početne demo podatke zaustavite backend i obrišite folder `backend/.localdb`.

## Objavljivanje

Render i Cloudflare preuzimaju kod s GitHuba, pa prvo postavite ovaj folder u svoj repozitorij.

### 1. Neon

Napravite projekat (regija Frankfurt, da bude blizu Rendera) i kopirajte connection string iz dugmeta **Connect**. Tabele i demo podaci se upišu sami pri prvom pokretanju backenda.

### 2. Render

**New > Blueprint**, izaberite repozitorij. Render čita `render.yaml` i traži:

| Varijabla | Vrijednost |
| --- | --- |
| `DATABASE_URL` | connection string iz Neona |
| `CORS_ORIGIN` | adresa frontenda, npr. `https://reoptics.vas-nalog.workers.dev`. Ako je još ne znate, upišite `http://localhost:5173` i promijenite poslije 3. koraka |
| `ADMIN_EMAIL` | e-mail za prijavu u `/admin` |
| `ADMIN_PASSWORD` | najmanje 10 znakova |

Kad se završi, otvorite `https://<ime>.onrender.com/health`. Treba da piše `{"ok":true}`.

### 3. Cloudflare

**Workers & Pages > Create > Import a repository**, pa podesite:

| Polje | Vrijednost |
| --- | --- |
| Root directory | `frontend` |
| Build command | `npm run build` |
| Deploy command | `npx wrangler deploy` |
| Build variable `VITE_API_URL` | adresa Render servisa, bez `/` na kraju |

Dobijenu adresu upišite u `CORS_ORIGIN` na Renderu. Ako kasnije dodate svoju domenu, upišite obje adrese odvojene zarezom.

`VITE_API_URL` se ugrađuje pri buildu, pa nakon promjene pokrenite novi deploy.

## Prilagođavanje za drugu radnju

Sve je u **Administracija > Postavke**: naziv, glavna boja, adresa, telefon, radno vrijeme, neradni dani, tekst "O nama", dostava, vrste i cijene stakala. Proizvodi i usluge imaju svoje stranice.

Jedna instalacija služi jednu radnju. Za novu radnju napravite novu Neon bazu, novi Render servis i novi Cloudflare projekat od istog koda (u `render.yaml` i `frontend/wrangler.jsonc` promijenite `name`).

Naočale su nacrtane iz mjera, oblika i boje upisanih u administraciji. Čim uz boju dodate fotografiju, prikazuje se ona.

## Prije nego što prava radnja krene s radom

- Demo brendovi, proizvodi, cijene i adresa su izmišljeni i treba ih zamijeniti.
- Tekstove "Dostava i povrat" i "Privatnost" (`frontend/src/pages/Misc.tsx`) treba da pregleda pravnik. Sajt čuva dioptrije, a to su zdravstveni podaci.
- Sajt ne šalje e-mail ni SMS. Nove narudžbe i termini se vide samo u administraciji.
- Plaćanje je pouzećem ili u radnji. Kartično plaćanje nije ugrađeno.
- Besplatni Render servis se gasi nakon 15 minuta bez posjeta i budi se oko minutu. Prije prezentacije otvorite sajt minutu ranije, a za stvarni rad uzmite plaćeni plan.

## Testovi

```powershell
cd backend
npm test
```
