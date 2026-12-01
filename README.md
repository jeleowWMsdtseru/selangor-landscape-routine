# Selangor landscape routine

Daily crew routes by district, read from vendors' Google Maps Timeline files and checked against the work plan. Replay a day and see missed, late and short stops.

![Selangor landscape routine](docs/preview.webp)

[Live demo](https://www.aitraining2u.com/selangor/landscape) · [Deployment guide with screenshots, EN/BM](https://www.aitraining2u.com/selangor/deploy) · [All Selangor exercises](https://www.aitraining2u.com/selangor)

> Mock data: vendors, schedules and movements are invented. With real files this is location data about workers, so tell them, get consent and follow the Personal Data Protection Act. Without shared upload, files stay in the browser. Android `semanticSegments` files have not been checked against a real export.

## Deploy

Anyone can copy this repository. It is plain HTML, CSS and JavaScript: there is nothing to build.

### Option 1: GitHub Pages (browser only)

1. Sign in to GitHub. Click **Use this template**, then **Create a new repository**.

   ![The Use this template menu](docs/steps/1-template.webp)

2. Choose your council's account, give it a name and set it to **Public** (Pages needs a paid plan for private repositories). Click **Create repository**.

   ![The form for the new repository](docs/steps/2-create.webp)

3. In your new repository open **Settings**, then **Pages**.
4. Under **Build and deployment**, set Source to **Deploy from a branch**, Branch to **main** and folder to **/ (root)**. Click **Save**.

   ![Pages settings with main and root chosen](docs/steps/3-pages.webp)

5. Wait a minute or two and refresh. Your address is shown at the top, in the form `https://YOUR-ACCOUNT.github.io/YOUR-REPOSITORY/`.

### Option 2: Vercel

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https://github.com/jeleowWMsdtseru/selangor-landscape-routine)

Sign in, follow the prompts to name your copy, and deploy it. Leave the build settings as they are. Vercel's free plan is for personal, non-commercial use, so check its terms or use a paid plan for council work.

### Optional: shared vendor upload (Vercel only)

Without this the dashboard still works, and files stay in the viewer's browser. Shared upload does not work on GitHub Pages or a plain web server.

1. In your Vercel project, open **Storage**, create a **Blob** store with **private** access, and connect it to the project. Choose a nearby region such as Singapore.
2. Open **Settings**, then **Environment Variables**, and add `LANDSCAPE_SECRET` with a random value of at least 32 characters. Keep it private: it is the viewer code, and vendor codes come from it.
3. Redeploy. Enter the viewer code on the dashboard to see a code for each vendor. Vendors upload at `/upload/`.

Uploads are kept for 45 days. Viewer access can delete everything.

### Option 3: your own server

![The Code menu with the clone address and Download ZIP](docs/steps/5-clone.webp)

```bash
git clone https://github.com/jeleowWMsdtseru/selangor-landscape-routine.git
```

Copy the folder to any web server (IIS, Apache or Nginx). To try it on your own computer first:

```bash
cd selangor-landscape-routine
```

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>.

## Change it for your council

| File | What it holds |
| --- | --- |
| `data/plan.json` | The work plan: `crews` (id, district, vendor, depot) and `sites` (id, crew, name, position, radius, tasks with minutes and weekdays). You can also upload a plan in the page. |
| `data/uploads/` | Sample Timeline files listed in `index.json`. |
| `geo.js` | District shapes. |
| `parse.js` | Reads Timeline files, hides home areas and off-hours movement, and scores each stop. The work-hours limit is set here. |
| `i18n/landscape.js` | Malay text. The English on the left must match the page. In Malay, run `SelangorLang.missing()` in the browser console to list text without a translation. |

Before you publish:

- Replace the AITraining2U logo and contact email with your own. The logo is a trademark and is not covered by the licence.
- Check every figure, rate and phone number.
- Search engines are told not to index the page. When you are ready, remove the `robots` line in `index.html` and the header in `vercel.json`.

## Ringkasan Bahasa Melayu

1. Klik **Use this template**, kemudian **Create a new repository**. Pilih akaun PBT anda dan tetapkan sebagai **Public**.
2. Buka **Settings**, kemudian **Pages**. Pilih **Deploy from a branch**, **main** dan **/ (root)**, dan klik **Save**.
3. Tunggu satu hingga dua minit. Alamat laman anda dipaparkan di bahagian atas.

Panduan penuh dengan tangkapan skrin: [www.aitraining2u.com/selangor/deploy](https://www.aitraining2u.com/selangor/deploy?lang=ms)

## Licence

Code: [PolyForm Noncommercial 1.0.0](LICENSE.md). Government bodies, schools, charities and individuals may use, change and deploy it. Commercial use needs permission: hi@aitraining2u.com. Keep the `NOTICE` file.

Third-party data and content keep their own terms:

- Mock routes follow OpenStreetMap roads through OSRM.
- Map data and street tiles: OpenStreetMap contributors, ODbL. Keep the attribution. The tiles come from the free openstreetmap.org service, which is for light use: choose a paid tile provider or your own GIS tiles before heavy public use.

An independent proof of concept by AITraining2U. Not an official government service. Provided as is, without warranty.
