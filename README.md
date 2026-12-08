# ReClip

ReClip is an AI video recreation and learning platform. A user supplies a reference video, then either:

- **Learn:** ReClip teaches them how to recreate it, step by step in CapCut, written so a 14-year-old can follow it from opening the app.
- **Create:** ReClip rebuilds the reference's editing with the user's own photos and clips.

Guests can use it without an account. Sign-in is only needed to download or save a video.

**Principles**
- Don't force registration.
- Don't make users learn editing words.
- Don't ask users to guess materials.
- Don't generate random edits: use the reference's own editing blueprint.
- Don't promise perfect recreation.

## What it can and cannot do

ReClip reads a finished video and works out the editing from the picture. It can only rebuild effects it has been taught.

**Recreated now**
- Cuts, split into an opening, a fast part and an ending
- Wave-tear, white-flash, blur and spin transitions
- Faded or rich colour looks, and blurred edge streaks
- Black flashes, black-and-white flickers and coloured edge fringes
- A title strip that slides down from the top
- Glowing captions that appear word by word, with `*red*` words
- A dripping-letter name ending on black
- An optional small name at the bottom
- Cuts moved to the beat of the user's song
- The sound of the user's own clips (single clips only)

**Not supported yet**
- 3D moves, person cut-outs and heavy visual effects
- The split white wipe
- Automatic reading of captions and speech
- Choosing the start point of a clip, and head-safe cropping
- Importing from a TikTok or Reels link (uploads only)

It was tuned on six short videos in one style. Other styles will be partly recreated at best, and the Learn lessons cover the rest.

## How it works

```
Website (Next.js)  ->  Engine (FastAPI)  ->  Gemini (describes the video)
      |                      |
   Firebase            Cloudinary (saved videos)
 (sign-in, projects)
```

1. The user uploads a reference. The engine measures it (PySceneDetect, OpenCV, librosa) and builds a **blueprint**: sections, shots, transitions, colour look, banner, captions and ending.
2. Gemini adds a plain-language description of each shot. If Gemini fails, the cuts and effects still work.
3. The user adds pictures, words and music. The engine renders the video frame by frame with FFmpeg and Pillow.
4. Guests watch a small preview. Signed-in users download the full video or save it to Cloudinary.

## Tech stack

| Part | Tools |
|---|---|
| Website | Next.js 16, TypeScript, Tailwind CSS v4, Framer Motion, Zustand, lucide-react |
| Engine | FastAPI, PySceneDetect, OpenCV, librosa, imageio-ffmpeg, Pillow |
| AI | Google Gemini (google-genai) |
| Accounts and data | Firebase Auth and Firestore |
| Video storage | Cloudinary |
| Tests | Pytest (engine) |
| Hosting | Vercel (website), a Docker host such as Render (engine) |

Planned: Redis and Celery for a shared job queue, and Vitest and Playwright for the website.

## Folder layout

```
reclip/
  app/              pages: landing, learn, create, analyze, upload, processing,
                    preview, project, dashboard, login, signup, settings, privacy, terms
  components/       Header, StartBox, ModeStart, AuthForm, CapCutGuide, Legal
  lib/              api, store, firebase, projects, capcut, sections
  firestore.rules   security rules for Firestore
  backend/
    main.py         API, CORS, analysis jobs
    analyzer.py     video info, scene cuts, beats
    blueprint.py    reads the editing: transitions, colour, banner, captions, ending
    fx.py           the effects, drawn frame by frame
    render.py       builds the video
    render_api.py   render routes
    effects.py      text drawing and beat snapping
    ai.py           Gemini
    security.py     upload limits, rate limit, sign-in check
    storage.py      Cloudinary saving
    fonts/          fonts used for titles and captions
    Dockerfile
    test_*.py
```

## Run it on your computer

You need Node.js 20 or newer and Python 3.11 or newer. These commands are for Git Bash on Windows.

**1. Website**
```
cd reclip
npm install
cp env.local.example .env.local
npm run dev
```
Fill in `.env.local` (see below). The site opens at http://localhost:3000.

**2. Engine** (in a second terminal)
```
cd reclip/backend
python -m venv .venv
.venv/Scripts/python -m pip install -r requirements.txt
.venv/Scripts/python -m uvicorn main:app --reload
```
The engine runs at http://localhost:8000. Its API page is at http://localhost:8000/docs.

**3. Tests**
```
cd reclip/backend
.venv/Scripts/python -m pytest -q
```

## Settings

Never commit these files or share their values. Add `.env`, `.env.local`, `backend/.venv`, `node_modules` and `.next` to `.gitignore`.

**`reclip/.env.local`** (website)
```
NEXT_PUBLIC_FIREBASE_API_KEY=
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=
NEXT_PUBLIC_FIREBASE_PROJECT_ID=
NEXT_PUBLIC_FIREBASE_APP_ID=
NEXT_PUBLIC_API_URL=http://localhost:8000
```
`NEXT_PUBLIC_API_URL` has no `/` at the end. On Vercel, set it to the engine's live address.

**`reclip/backend/.env`** (engine)
```
GEMINI_API_KEY=            # create one at aistudio.google.com/apikey, no quotes or spaces
FIREBASE_PROJECT_ID=
CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=
UPLOADS_PER_HOUR=10        # optional
GEMINI_MODEL=              # optional
```
Publish `firestore.rules` in the Firebase console.

## Going live

Vercel only hosts the website. The engine needs its own host.

1. **Push to GitHub** in a private repo, after checking that no secret files are included.
2. **Engine:** deploy `backend/` to Render, Railway or Fly.io using the `Dockerfile`. Set the five environment variables above. Use **one instance with at least 2 GB of memory**, because video work is heavy. Jobs live in that instance's memory and disk, so a restart loses them.
3. **CORS:** in `backend/main.py`, add the website's address to `allow_origins`, for example `https://your-site.vercel.app`. Use the website's address, not the engine's, with `https://` and no `/` at the end.
4. **Website:** import the repo into Vercel and set the `NEXT_PUBLIC_*` values. Set `NEXT_PUBLIC_API_URL` to the engine's address, then **redeploy**, because Vercel only reads it at build time.
5. **Firebase:** add the Vercel domain under Authentication, Settings, Authorized domains.
6. **Test the live site:** upload a reference, make a video, sign up, download, save and open the project.

## Troubleshooting

| Message or sign | Cause and fix |
|---|---|
| "Cannot reach the ReClip engine" | The message is shown for any failed request. Open the browser Console (F12). A CORS error means the website's address is missing from `allow_origins`. A double `//` in the address means `NEXT_PUBLIC_API_URL` ends with `/`. Otherwise the engine may be asleep, or out of memory and restarting. |
| `/health` returns `{"ok":true}` but uploads fail | CORS, or the engine ran out of memory during analysis or render. Check the host's logs for "Killed" or "out of memory". |
| "Gemini could not describe this video" | Read the engine log line starting `Gemini description failed`. A 401 `API key not valid` means the key is wrong or pasted with quotes or spaces. Cuts and effects still work without Gemini. |
| `.venv\Scripts\python` not found in Git Bash | Use forward slashes: `.venv/Scripts/python`. |
| Build error about `@fontsource-variable` | Run `npm install` in the project root. |
| Titles or the ending look wrong | Check that `backend/fonts` exists. |
| Video missing after a restart | Jobs and files are kept in memory and temporary disk. Redis and Celery are the planned fix. |

## Known limits

- **Memory:** the engine keeps jobs in memory. Run one instance, and expect jobs to be lost on restart.
- **Limits:** uploads are 100 MB, references are analysed up to 35 seconds (longer videos use too much memory for a small server), and the engine caps files per video and uploads per hour.
- **Cloudinary:** 20 saved videos per user, 100 MB each.
- **Untested by the author against live services:** Firebase sign-in and data, Cloudinary, and the CapCut lessons inside the app.
- **Legal:** the Privacy and Terms pages are drafts that need a lawyer's review. Users upload other people's videos, so decide what you allow and write it in the Terms. Gemini's terms bar apps likely used by under-18s, so check that against your audience.

## Roadmap

- Clip start point and head-safe cropping
- More effects: split white wipe, 3D moves, person cut-outs
- Automatic caption reading and timing
- Closer colour and strength matching, tested on more reference styles
- Redis and Celery job queue
- Frontend tests with Vitest and Playwright
- Link import, only if the platform and copyright risks are accepted
- Paid plans
