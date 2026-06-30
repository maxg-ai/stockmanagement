# Stock Control

An interactive availability and clash checker for event / structure hire stock. Set each job's
out and back dates and it shows, live, where stock is over-committed across overlapping jobs.

Same engine as the Excel model: availability on any date = what you own minus everything
committed to jobs running that day.

## Put it online with GitHub (no install, no admin)

GitHub builds and hosts the app for you in the cloud, so you never need Node.js or admin rights
on your laptop.

1. Create a new repository on GitHub (the "+" top-right -> New repository). A **public** repo is
   fine here because this project ships with sample data only.
2. On the new repo's page, choose **Add file -> Upload files**, then drag in everything from this
   folder (keep the folder structure). On Windows all files are visible; on a Mac, press
   **Cmd + Shift + .** in Finder first so the hidden `.github` folder shows. Commit the upload.
3. Go to **Settings -> Pages**. Under "Build and deployment", set **Source** to **GitHub Actions**.
4. Open the **Actions** tab and wait for the "Deploy to GitHub Pages" run to finish (about a
   minute). Your link appears there and under Settings -> Pages, as
   `https://<your-username>.github.io/<repo-name>/`.

Any time you push a change, it rebuilds and updates automatically.

## Loading your real stock

The deployed site shows sample data so nothing confidential is ever published. To work with your
real numbers, click **Refresh from export** in the app and pick your `Stock_Control.xlsx`. That
data is read in your browser only and is never uploaded to GitHub or anywhere else.

(If you ever want the real data hosted privately instead, that needs a paid GitHub plan for
private Pages, or hosting behind your company's own login. Happy to help with that separately.)

## Using it

- **Job timeline** - change each job's Out (leaves) and Back (returns) dates, or its status.
  Everything below recomputes instantly.
- **Clashes** - every item that needs more than you own on the day demand peaks.
- **Availability** - a colour-coded calendar; pick the start of the 28-day window.
- **Fit check** - test a prospective job's dates and items before you commit.
- **All items** - search, filter by category, snapshot free stock on any date.

## Running it locally (optional, needs Node 18+)

If you ever have a machine with Node.js, from this folder:

```bash
npm install
npm run dev
```

Vite prints a local URL to open. The data lives in `src/seed.json`.

## What's here

- `src/StockControl.jsx` - the whole app.
- `src/seed.json` - sample data (replace via the in-app upload, or edit this file).
- `.github/workflows/deploy.yml` - the cloud build-and-publish step.
- Standard Vite + React scaffolding.
