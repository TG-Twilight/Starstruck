<div align="left">
<a href="/README.md">中文</a>&nbsp;|&nbsp;
<a href="/assets/README_en-US.md">English</a> &nbsp;|&nbsp;
<a href="https://awavenue.top/">友情客串😜</a> &nbsp;|&nbsp;
<a href="https://t.me/AWAvenue/893">加入频道</a>
</div>
<br>

<p align="center">
  <a href="https://star.awads.cc"><img src="/assets/screenshot-title.png" alt="Starstruck 首页：像素风夜空里，一座山坡上的人抬头看着由 Star 组成的星系"></a>
</p>

# 🧊 Starstruck

👀 **Starstruck** 把任意 GitHub 仓库的 Star 变成一片真实的星空。如果那是你自己的仓库，它还能认出哪些“显赫人物”点过 Star。

👉 直接用：**[star.awads.cc](https://star.awads.cc)**，不用安装。

用来做什么？很简单：
**写论文、做展示、朋友圈发疯、吹牛逼的时候用！**

> “这个项目可是 XX 大佬也 Star 过的！”
> “我们的开源库被 30 个粉丝过千、总 Star 过万的开发者关注了！”
> “我不是在卷，我只是在拿数据说话。”

---

## 🌌 看天

输入 `owner/repo`，或者把 GitHub 链接里的域名换掉：

```
https://github.com/TG-Twilight/AWAvenue-Ads-Rule
https://star.awads.cc/TG-Twilight/AWAvenue-Ads-Rule
```

<img src="/assets/screenshot-peak.png" alt="AWAvenue-Ads-Rule 的星系，2026 年 12 月 27 日新增的 364 颗 Star 被点亮成橙色">

- **一个光点 = 一颗 Star**，不多不少。天上没有一颗是装饰。
- **星系**：从中心往外是时间，一圈是一年。爆火的那几天会聚成一团星云。
- **天际线**：同一批星星落下来，排成能读数的图表。
- 山坡上那位会告诉你：第一颗是哪天来的，哪天最亮，流星雨来过几次。
- 可以打开声音，听你的仓库长大。
- 可以导出 3:4 的海报，发朋友圈正好。

不需要 Token。没登录时 GitHub 每小时给 60 次请求，大约够看几个仓库。

## ✨ 点亮名字

这是 Starstruck 本来的功能：看看是谁点的 Star，以及他们自己有多少 Star、多少关注者。

> [!IMPORTANT]
> 2026 年 6 月 30 日，GitHub [宣布](https://github.blog/changelog/2026-06-30-upcoming-access-restrictions-to-public-api-endpoints-and-ui-views/)只有仓库的**管理员和协作者**才能查看 Star 名单。所以这一步只对你自己的仓库有效，别人的仓库谁来都查不到。

1. 打开你的仓库，点「点亮名字」。
2. 按提示生成一个 Token。名称和权限已经填好，Repository access 选「Only select repositories」，只勾这一个仓库，有效期一天就够。GitHub 只对有 Contents 读写权限的 Token 交出名单，只读的不行；网站本身只读，不会改你的仓库。
3. 贴回来，看着名字一个个亮起来。

大佬会变成天上最亮的星。名册可以排序、搜索，导出 Excel / CSV / JSON，还会替你写好吹牛的话。

| 星等 | 自己仓库的总 Star 或关注者，取高的那个 |
| --- | --- |
| 一等星 | ≥ 10,000 |
| 二等星 | ≥ 1,000 |
| 三等星 | ≥ 100 |
| 四等星 | ≥ 10 |
| 微光 | 其他人，但也是真的喜欢你 |

**你的 Token 去了哪里？** 哪儿也没去。这个网站没有后端，Token 只留在当前标签页，只发给 `api.github.com`，关掉页面就没了。网页的 CSP 也禁止它连接别的地方。

---

## 🚀 自己部署一份

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https://github.com/TG-Twilight/Starstruck)

纯静态网站，不需要服务器、数据库和环境变量。换成别的静态托管也行，把 `dist/` 传上去，再把所有路径指向 `index.html` 就好。

## 🛠️ 开发

需要 Node.js 22 以上。

```bash
npm install
npm run dev
npm test
npm run build
```

| 目录 | 内容 |
| --- | --- |
| `src/core` | GitHub 接口、统计、导出，不依赖界面 |
| `src/sky` | 星系布局、WebGL 渲染、山坡和那位观星的人 |
| `src/ui` | 首页、对话框、名册 |
| `src/i18n.ts` | 中英文案。加了新字以后跑一次 `npm run font` |
| `legacy` | 2025 年的 Python 脚本，留作纪念。它会把查询失败的人记成 0 颗 Star，别再用它的数据了 |

---

## 🔒 注意事项

- 日期都按 UTC 计算，跟 GitHub 一致。
- 取消 Star 的人不会出现在统计里。
- GitHub 最多给出前 4 万人的名单，更大的仓库会提示不完整。
- 提瓦特大陆用户请自行解决访问 GitHub 的问题。
- 本工具仅用于数据探索、社交分析、学术交流等良性用途，请遵守 GitHub ToS。

## 🧊 Starstruck 是什么意思？

> /ˈstɑː.strʌk/
> “目睹名人时的震惊、仰慕状态。”

用 Star 看 Star，感受“星光熠熠”。

## 🙏 致谢

- [Rovniced/Star-struck-vercel](https://github.com/Rovniced/Star-struck-vercel)：群友做的第一个网页版，star.awads.cc 之前跑的就是它。
- [缝合像素字体 Fusion Pixel](https://github.com/TakWolf/fusion-pixel-font)：界面上的像素字，以 [OFL](/src/assets/fusion-pixel.OFL.txt) 授权。

有建议、Bug 或想一起开发？欢迎提 Issue 或 PR！
