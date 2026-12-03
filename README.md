# ReClip frontend

See it. Learn it. Recreate it.

## Setup
1. Install packages:
   ```bash
   npm install
   npm i framer-motion lucide-react zustand firebase @fontsource-variable/bricolage-grotesque @fontsource-variable/instrument-sans
   ```
2. Create `.env.local` with your Firebase web config.
3. In Firebase, enable Google and Email/Password sign-in.
4. Create a Firestore database and publish the rules.
5. Start the app:
   ```bash
   npm run dev
   ```
6. Open http://localhost:3000

## Folders
- `app/`: pages
- `components/`: shared UI
- `lib/`: Firebase, projects and state

## Current limits
- Analysis, rendering and preview use sample data.
- Media files are not stored yet.
- Privacy and Terms are drafts.