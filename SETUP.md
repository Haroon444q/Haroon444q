# Set up Haroon's pixel profile

This folder is designed for the existing GitHub profile repository: `Haroon444q/Haroon444q`.

## 1. Back up and clone

Before replacing the current profile README, save a copy of it. Then clone the profile repository:

```bash
git clone https://github.com/Haroon444q/Haroon444q.git
cd Haroon444q
```

Copy the contents of this project into the cloned repository. Keep the existing `.git` folder.

## 2. Preview locally

Node.js 22 or newer is required. This project uses Node's built-in modules, so there are no third-party dependencies.

```bash
npm ci
npm run render
```

Open `preview/index.html` in a browser to switch between the light and dark cards. The renderer first looks for `profile/avatar.png`; otherwise it fetches your public GitHub avatar from `profile/config.json`. If neither is available, it uses a pixel monogram fallback. The avatar converter supports standard 8-bit PNG files.

## 3. Configure your profile

Edit `profile/config.json` for your name, role, location, avatar URL, stack, project descriptions and links. To use a different portrait, add a square PNG as `profile/avatar.png`. The current content intentionally shows one public project—Lead Machine—and two clearly labelled works in progress. Do not add a repo link to a project until it is public.

## 4. Sync real GitHub numbers

The workflow at `.github/workflows/profile-cards.yml` runs daily, on relevant profile-source changes, and manually from the Actions tab. It uses the repository's built-in `GITHUB_TOKEN`, requests only public profile/repository contribution data, and updates the generated README and SVG cards. Until the first successful run, activity and language cards show `SYNC PENDING` rather than invented numbers.

In GitHub, open **Settings → Actions → General → Workflow permissions** and ensure the workflow has read/write access. The workflow file also declares `contents: write`.

## 5. Push when ready

```bash
git add .
git commit -m "Build animated pixel profile"
git push origin main
```

The workflow will render the cards after the push. You can also run **Actions → Profile cards → Run workflow** manually.

## Notes

- The README and SVG cards are generated. Edit `profile/config.json`, then run `npm run render`.
- `profile/data/github.json` is fetched output and is intentionally git-ignored.
- The card animations are CSS keyframes inside the SVGs. Reduced-motion preferences show the finished state.
- The SVGs are local files in the repository; the README uses `<picture>` to select light or dark variants.
- This project does not push changes by itself. You control the Git commit and push.
