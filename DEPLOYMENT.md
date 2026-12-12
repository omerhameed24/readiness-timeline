# Deploying the Readiness Timeline to GitHub Pages

This prototype is a set of static files, so it hosts for free on GitHub Pages with no build step.
Deploy the **contents of this `prototype/` folder** to the **root** of a repository.

> You deploy this yourself. The steps below do not publish anything automatically. The repository
> name `readiness-timeline` is only a suggestion; any name works.

---

## Method A: upload through the GitHub website (no Git needed)

1. Sign in to <https://github.com>.
2. Click **New** to create a new **public** repository named `readiness-timeline`. Do **not** add a
   README (this folder already has one).
3. On the empty repository page, click **uploading an existing file**.
4. Drag in **the contents of this folder**: `index.html`, `styles.css`, `app.js`, `.nojekyll`,
   `README.md`, `DEPLOYMENT.md`, `TEST_CASES.md` and the `assets/` folder. Upload the **files**, not
   the enclosing `prototype` folder, so that `index.html` ends up at the repository **root**.
   - If `.nojekyll` is hard to drag (hidden dotfile), create it in the browser: **Add file → Create
     new file**, name it `.nojekyll`, leave it empty, commit.
5. Commit directly to the **main** branch.
6. Open **Settings → Pages**.
7. Under **Build and deployment**, set **Source** to **Deploy from a branch**.
8. Select branch **main** and folder **/ (root)**. Click **Save**.
9. Wait ~1 minute, then refresh. Pages shows **Your site is live at**
   `https://USERNAME.github.io/readiness-timeline/`.
10. Open that URL and click through all four screens to confirm it works.

---

## Method B: Git command line

First create a **new empty public repository** on GitHub (no README/.gitignore). Then, from **inside
this `prototype/` folder**:

```bash
git init
git add .
git commit -m "Initial Readiness Timeline prototype"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/readiness-timeline.git
git push -u origin main
```

Replace `YOUR_USERNAME` with your GitHub username. Then enable Pages exactly as in **Method A, steps
6–10**.

For later updates:

```bash
git add .
git commit -m "Improve Readiness Timeline prototype"
git push
```

> Initialise Git **inside `prototype/` only**. Do not run `git init` in the parent academic project
> folder, which contains private coursework.

---

## Troubleshooting

| Symptom | Likely cause | Fix |
|---------|--------------|-----|
| **404** at the Pages URL | `index.html` is not at the repo root (it is inside a nested `prototype/` folder), or Pages is not enabled yet | Move the files to the root; confirm Settings → Pages shows branch **main**, folder **/ (root)**. |
| Page loads but **no styling / not interactive** | `styles.css` or `app.js` did not upload, or the path is wrong | Confirm all three files sit next to `index.html`. The HTML uses relative paths (`./styles.css`, `./app.js`). Do not change them to `/styles.css`. |
| Styling missing **only on Pages**, fine locally | Jekyll processing | Make sure the empty **`.nojekyll`** file is present at the root. |
| **Wrong branch/folder** published | Pages set to the wrong source | Settings → Pages → branch **main**, folder **/ (root)**, Save. |
| Looks for a **custom Actions workflow** | Source set to "GitHub Actions" | Switch Source back to **Deploy from a branch**; this app needs no workflow. |
| **Old version** still shows | Browser cache / Pages build delay | Hard-refresh (Ctrl/Cmd+Shift+R); wait a minute for the build to finish. |
| Works locally, **breaks hosted** | A root-relative path or a dependency on a local server | This prototype avoids both; if you edited it, keep paths relative and avoid server-only features. |
| **Nested folder uploaded** | The `prototype` folder itself was uploaded | Re-upload so that `index.html` is at the repository root. |
| **Git authentication / remote** errors | Wrong remote URL or missing credentials | Check `git remote -v`; use a personal access token or the GitHub CLI (`gh auth login`) to authenticate. |

Reference: GitHub Pages, "Configuring a publishing source for your GitHub Pages site"
(docs.github.com).
