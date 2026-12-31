<div align="left">
<a href="/README.md">中文</a>&nbsp;|&nbsp;
<a href="/assets/README_en-US.md">English</a> &nbsp;|&nbsp;
<a href="https://awavenue.top/">Guest appearances😜</a> &nbsp;|&nbsp;
<a href="https://t.me/AWAvenue/893">Join Telegram Channel</a>
</div>
<br>

<p align="center">
  <a href="https://star.awads.cc"><img src="/assets/screenshot-title.png" alt="Starstruck title screen: someone on a hill at night looks up at a pixel-art galaxy made of stars"></a>
</p>

# 🧊 Starstruck

👀 **Starstruck** turns the stars of any GitHub repo into a real night sky. If the repo is yours, it also recognises the famous developers among them.

👉 Try it: **[star.awads.cc](https://star.awads.cc)**. Nothing to install.

What’s it for? Simple:
**For papers, presentations, social posts, or just plain flexing!**

> “Even *that* dev starred our project!”
> “Our open-source repo is starred by 30 developers with 1k+ followers and 10k+ stars combined!”
> “This isn’t bragging. It’s *data-driven storytelling*.”

---

## 🌌 Look up

Type `owner/repo`, or swap the domain in any GitHub link:

```
https://github.com/TG-Twilight/AWAvenue-Ads-Rule
https://star.awads.cc/TG-Twilight/AWAvenue-Ads-Rule
```

<img src="/assets/screenshot-peak.png" alt="The galaxy of AWAvenue-Ads-Rule with the 364 stars of December 27, 2026 lit up in orange">

- **One light = one star**, no more and no less. Nothing up there is decoration.
- **Galaxy**: time runs outward from the centre, one turn per year. Days when a repo blew up form glowing clusters.
- **Skyline**: the same stars come down and line up into a chart you can read.
- The person on the hill tells you when the first star came, which day was brightest, and how many meteor showers there have been.
- Turn on sound to hear your repo grow up.
- Export a 3:4 poster to share.

No token needed. GitHub allows 60 requests an hour without one, enough for a few repos.

## ✨ Name the stars

This is what Starstruck was made for: who starred the repo, and how many stars and followers do they have themselves?

> [!IMPORTANT]
> On June 30, 2026, GitHub [announced](https://github.blog/changelog/2026-06-30-upcoming-access-restrictions-to-public-api-endpoints-and-ui-views/) that only a repo’s **admins and collaborators** can see who starred it. So this works for your own repos. Nobody can look up other people’s.

1. Open your repo and click “Name the stars”.
2. Follow the link to create a token. Name and permissions are filled in; under Repository access pick “Only select repositories” and tick just this one repo. One day of validity is plenty. GitHub hands the list only to tokens with Contents read and write, read-only is not enough; the site itself only reads and never changes your repo.
3. Paste it and watch the names light up.

Famous developers become the brightest stars. The roster can be sorted, searched and exported to Excel, CSV or JSON, and it writes your bragging lines for you.

| Magnitude | Own stars or followers, whichever is higher |
| --- | --- |
| 1st | ≥ 10,000 |
| 2nd | ≥ 1,000 |
| 3rd | ≥ 100 |
| 4th | ≥ 10 |
| Faint | Everyone else, and they like you too |

**Where does your token go?** Nowhere. The site has no backend. The token stays in the current tab, is sent only to `api.github.com`, and is gone when you close the page. The page’s CSP forbids connecting to anything else.

---

## 🚀 Deploy your own

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https://github.com/TG-Twilight/Starstruck)

It’s a static site: no server, database or environment variables. Any other static host works too. Upload `dist/` and send every path to `index.html`.

## 🛠️ Development

Requires Node.js 22 or later.

```bash
npm install
npm run dev
npm test
npm run build
```

| Directory | What’s inside |
| --- | --- |
| `src/core` | GitHub API, statistics and exports, independent of the UI |
| `src/sky` | Galaxy layout, WebGL renderer, the hill and the stargazer |
| `src/ui` | Title screen, dialogs, roster |
| `src/i18n.ts` | Chinese and English copy. Run `npm run font` after adding new characters |
| `legacy` | The Python script from 2025, kept for old times’ sake. It records failed lookups as 0 stars, so don’t rely on its numbers |

---

## 🔒 Notes

- All dates are UTC, same as GitHub.
- People who took their star back are not counted.
- GitHub lists at most the first 40,000 stargazers. The site tells you when a list is incomplete.
- This tool is intended for research, social analysis and academic exploration. Please respect GitHub’s ToS.

## 🧊 What does “Starstruck” mean?

> /ˈstɑː.strʌk/
> “Awed or fascinated by someone famous.”

A tool that lets you *see the stars*… through GitHub stars.

## 🙏 Thanks

- [Rovniced/Star-struck-vercel](https://github.com/Rovniced/Star-struck-vercel): the first web version, made by a community member. It used to run at star.awads.cc.
- [Fusion Pixel](https://github.com/TakWolf/fusion-pixel-font): the pixel typeface, licensed under the [OFL](/src/assets/fusion-pixel.OFL.txt).

Got suggestions, found a bug, or want to collaborate? Feel free to open an issue or PR!
