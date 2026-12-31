import { computed, signal } from '@preact/signals';

export type Lang = 'zh' | 'en';

const KEY = 'starstruck-lang';
const stored = typeof localStorage === 'undefined' ? null : localStorage.getItem(KEY);
export const lang = signal<Lang>(
  stored === 'zh' || stored === 'en'
    ? stored
    : typeof navigator !== 'undefined' && !navigator.language.toLowerCase().startsWith('zh')
      ? 'en'
      : 'zh',
);

export function setLang(l: Lang) {
  lang.value = l;
  localStorage.setItem(KEY, l);
}

const locale = (l: Lang) => (l === 'zh' ? 'zh-CN' : 'en-US');

export const num = (n: number) => Math.round(n).toLocaleString('en-US');

/** All dates are UTC days, matching how GitHub buckets stars. */
export const date = (d: Date, l: Lang = lang.value) =>
  new Intl.DateTimeFormat(locale(l), {
    year: 'numeric',
    month: l === 'zh' ? 'long' : 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(d);

export const clock = (ms: number, l: Lang = lang.value) =>
  new Intl.DateTimeFormat(locale(l), { hour: '2-digit', minute: '2-digit' }).format(ms);

const zh = {
  tagline: '看看是谁点亮了你的仓库',
  inputLabel: 'GitHub 仓库',
  placeholder: 'owner/repo',
  go: '抬头看',
  going: '正在看……',
  nowShowing: (repo: string, n: string) => `此刻天上是 ${repo} 的 ${n}\u00a0颗\u00a0Star。每个光点都是真的，一颗不多。`,
  lookCloser: '走近看看',
  badInput: '这不像一个仓库。试试 owner/repo，或者直接贴 GitHub 链接。',
  home: '回到首页',
  galaxy: '星系',
  skyline: '天际线',
  replay: '重播',
  skip: '跳过',
  sound: '声音',
  records: '观测记录',
  roster: '名册',
  poster: '海报',
  close: '关闭',
  light: '点亮名字',
  langSwitch: 'English',
  perTurn: { year: '一圈 = 一年', quarter: '一圈 = 一季度', month: '一圈 = 一个月', week: '一圈 = 一周' },
  perColumn: (d: number) => (d === 1 ? '一列 = 一天' : d === 7 ? '一列 = 一周' : `一列 = ${d / 7} 周`),
  oneDot: '一个光点 = 一颗 Star',
  stars: (n: string) => `${n} 颗`,
  stageLabel: (repo: string, n: string) =>
    `${repo} 的 ${n} 颗 Star 组成的星空。按左右方向键逐段查看，完整数字在「观测记录」里。`,
  next: '继续',
  nothing: '（安静的一段）',

  err: {
    notFound: (repo: string) => `我没找到 ${repo}。名字对吗？私有仓库我也看不见。`,
    rate: (t: string) => `GitHub 让我歇到 ${t}。没有 Token 时，每小时只能看几个仓库。`,
    network: '连不上 GitHub。检查一下网络，再试一次。',
    server: 'GitHub 那边出了点状况，过一会儿再试。',
    empty: (repo: string) => `${repo} 的天上还没有星星。第一颗会是谁点的？`,
    webgl: '你的浏览器没有开启 WebGL2，画不出星空。数字还是可以在「观测记录」里看。',
  },

  say: {
    total: (n: string, nights: string) => `${n} 颗，用了 ${nights} 个晚上。每一颗，都是有人亲手点的。`,
    few: (n: string) => `${n} 颗。不多，但每一颗都是有人亲手点的。`,
    first: (d: string) => `最靠里的那颗最早，${d}。所有事情都是从那晚开始的。`,
    peak: (d: string, n: string, x: string) => `看见最亮的那一团了吗？${d}，一天 ${n} 颗，是平时的 ${x} 倍。那天发生什么了？`,
    showers: (k: number) => `像这样的流星雨，一共来过 ${k} 次。`,
    streak: (n: string, from: string) => `从 ${from} 起，连续 ${n} 天，天天都有新的星星。`,
    silence: (n: string) => `也有过连着 ${n} 天，一颗都没有。但天还在。`,
    recent: (n: string) => `有一半的星星，是最近 ${n} 天才亮起来的。`,
    early: (n: string) => `头 ${n} 天，就亮了一半的星星。`,
    who: '想知道它们都是谁？如果这是你的仓库，我能认出来。',
    snapshot: (d: string) => `（这片天是 ${d} 拍下的。）`,
    crowd: (a: string, b: string) => `认出来了！${a} 颗一等星，${b} 颗二等星。`,
    crowdNone: '认出来了。没有一等星，但这些人都是真的喜欢你写的东西。',
    celeb: (who: string, stars: string) => `等等……那颗是 ${who}？！自己就有 ${stars} 颗 Star！`,
    celebFans: (who: string, fans: string) => `等等……那颗是 ${who}？！有 ${fans} 个人关注！`,
    work: (repo: string) => `代表作是 ${repo}。`,
  },

  token: {
    title: '点亮名字',
    why: '2026 年 6 月起，GitHub 只把 Star 名单给仓库的管理员和协作者看。所以这一步只对你自己的仓库有效。',
    step1: '生成一个 Token',
    step1Link: '去 GitHub 生成',
    step1Detail: (repo: string) =>
      `名称和权限都替你填好了，只差一步：Repository access 选「Only select repositories」，勾上 ${repo}，别的都不用勾。不选的话，拿不到名单。`,
    step1Write: '为什么要「Contents 读写」？GitHub 只对有写权限的 Token 交出名单，只读的我试过，不给。这个网站只读，不会改你的仓库。有效期一天就够，用完删掉更安心。',
    step2: '贴到这里',
    label: 'GitHub Token',
    start: '开始点名',
    safe: 'Token 只留在这个标签页，只发给 api.github.com，关掉页面就没了。',
    forget: '忘掉 Token 和缓存',
    forgotten: '已经忘掉了',
    badToken: 'GitHub 不认这个 Token。是不是过期了，或者没复制完整？',
    notCollaborator: (repo: string) =>
      `GitHub 不肯给 ${repo} 的名单。最常见的原因是 Token 没选中这个仓库：Repository access 要选「Only select repositories」再勾上它，不能停在「Public repositories」。还要有 Contents 读写权限，而且你得是它的管理员或协作者。`,
  },

  roll: {
    listing: (n: string) => `正在抄名单，已经 ${n} 人……`,
    naming: (a: string, b: string) => `正在认人，${a} / ${b}`,
    waiting: (t: string) => `GitHub 让我歇口气，${t} 自动继续。不用守着。`,
    stop: '停下',
    failed: (n: string) => `有 ${n} 人没认出来，表里标成了「失败」，没有当成 0。`,
    retry: '再认一次',
    truncated: 'GitHub 最多只给前 4 万人的名单，更晚的没有拿到。',
    paused: (n: string) => `停下了，还有 ${n} 人没认。认过的都记着，继续时不会重来。`,
    resume: '继续点名',
  },

  list: {
    all: '全部',
    magnitude: { 1: '一等星', 2: '二等星', 3: '三等星', 4: '四等星', 5: '微光' },
    rule: '星等看自己仓库的总 Star 和关注者，取高的那个：一等过万，二等过千，三等过百，四等过十。',
    search: '找人',
    sort: '排序',
    byStars: '总 Star',
    byFollowers: '关注者',
    byRecent: '最近点的',
    person: '用户',
    work: '代表作',
    failed: '失败',
    pending: '还没认',
    more: (n: string) => `再看 ${n} 位`,
    none: '没有符合的人。',
    export: '导出',
    locate: (who: string) => `在天上找到 ${who}`,
    brag: '拿去吹',
    copy: '复制',
    copied: '复制好了',
    bragCount: (repo: string, n: string) => `${repo} 被 ${n} 位 Star 或关注者过千的开发者 Star 过。`,
    bragName: (repo: string, who: string, stars: string) => `这个项目可是 ${who}（${stars} Star）也 Star 过的！（${repo}）`,
    bragTotal: (n: string) => `我们的 Stargazer 加起来，自己就有 ${n} 颗 Star。`,
  },

  facts: {
    total: 'Star 总数',
    first: '第一颗',
    peak: '最亮的一天',
    streak: '最长连续天数',
    silence: '最长安静天数',
    showers: '流星雨',
    half: '一半的 Star 来自最近',
    days: (n: string) => `${n} 天`,
    times: (n: number) => `${n} 次`,
    showersRule: '单日新增达到平时 4 倍以上、且不少于 5 颗，算一次。日期都按 UTC。',
    milestones: '里程碑',
    monthly: '逐月',
    month: '月份',
    added: '新增',
    running: '累计',
    source: '数据来自 GitHub 公开的 Star 历史。取消 Star 的人不会算在里面。',
  },

  poster_: {
    title: '海报',
    save: '保存图片',
    line: (nights: string) => `${nights} 个晚上，点亮了这片天`,
    peak: (d: string, n: string) => `最亮的一天  ${d}  +${n}`,
    first: (d: string) => `第一颗  ${d}`,
    mags: (a: string, b: string) => `一等星 ${a} 颗    二等星 ${b} 颗`,
    making: '正在冲洗……',
  },
};

type Copy = typeof zh;

const en: Copy = {
  tagline: 'See who lit up your repo',
  inputLabel: 'GitHub repository',
  placeholder: 'owner/repo',
  go: 'Look up',
  going: 'Looking…',
  nowShowing: (repo, n) => `Up there right now: the ${n}\u00a0stars of ${repo}. Every point of light is real, not one extra.`,
  lookCloser: 'Look closer',
  badInput: "That doesn't look like a repo. Try owner/repo, or paste a GitHub link.",
  home: 'Back to start',
  galaxy: 'Galaxy',
  skyline: 'Skyline',
  replay: 'Replay',
  skip: 'Skip',
  sound: 'Sound',
  records: 'Records',
  roster: 'Roster',
  poster: 'Poster',
  close: 'Close',
  light: 'Name the stars',
  langSwitch: '中文',
  perTurn: { year: 'One turn = a year', quarter: 'One turn = a quarter', month: 'One turn = a month', week: 'One turn = a week' },
  perColumn: (d) => (d === 1 ? 'One column = a day' : d === 7 ? 'One column = a week' : `One column = ${d / 7} weeks`),
  oneDot: 'One light = one star',
  stars: (n) => `${n} stars`,
  stageLabel: (repo, n) =>
    `Night sky made of the ${n} stars of ${repo}. Use the left and right arrow keys to step through time; all numbers are under Records.`,
  next: 'Next',
  nothing: '(a quiet stretch)',

  err: {
    notFound: (repo) => `I can't find ${repo}. Is the name right? Private repos are invisible to me.`,
    rate: (t) => `GitHub told me to rest until ${t}. Without a token I only get a few repos an hour.`,
    network: "Can't reach GitHub. Check your connection and try again.",
    server: 'Something is off on GitHub’s side. Try again in a bit.',
    empty: (repo) => `No stars over ${repo} yet. Who will light the first one?`,
    webgl: 'WebGL2 is off in this browser, so I can’t draw the sky. The numbers are still under Records.',
  },

  say: {
    total: (n, nights) => `${n} stars over ${nights} nights. Somebody pressed the button for every single one.`,
    few: (n) => `${n} stars. Not many, but somebody pressed the button for every one.`,
    first: (d) => `The innermost one is the oldest: ${d}. Everything started that night.`,
    peak: (d, n, x) => `See the brightest clump? ${d}: ${n} in a day, ${x}× the usual. What happened?`,
    showers: (k) => `There have been ${k} meteor showers like that.`,
    streak: (n, from) => `Starting ${from}, new stars came every day for ${n} days straight.`,
    silence: (n) => `There were also ${n} days in a row with nothing at all. The sky stayed put.`,
    recent: (n) => `Half of these stars lit up in the last ${n} days.`,
    early: (n) => `Half of these stars were already up after ${n} days.`,
    who: 'Want to know who they are? If this is your repo, I can recognise them.',
    snapshot: (d) => `(This sky was captured on ${d}.)`,
    crowd: (a, b) => `Got them! First magnitude: ${a}. Second magnitude: ${b}.`,
    crowdNone: 'Got them. No first-magnitude names, but these people all liked what you made.',
    celeb: (who, stars) => `Wait… is that ${who}?! They have ${stars} stars of their own!`,
    celebFans: (who, fans) => `Wait… is that ${who}?! ${fans} people follow them!`,
    work: (repo) => `Best known for ${repo}.`,
  },

  token: {
    title: 'Name the stars',
    why: 'Since June 2026, GitHub shows the list of stargazers only to a repo’s admins and collaborators. So this works for your own repos only.',
    step1: 'Create a token',
    step1Link: 'Create it on GitHub',
    step1Detail: (repo) =>
      `Name and permissions are filled in for you. One thing left: under Repository access pick “Only select repositories” and tick ${repo}, nothing else. Skip that and GitHub won’t give up the list.`,
    step1Write: 'Why “Contents: read and write”? GitHub hands the list only to tokens that can write. I tried read-only; no luck. This site only reads and never changes your repo. One day of validity is plenty, and you can delete the token afterwards.',
    step2: 'Paste it here',
    label: 'GitHub token',
    start: 'Start roll call',
    safe: 'The token stays in this tab, goes only to api.github.com, and is gone when you close the page.',
    forget: 'Forget token and cache',
    forgotten: 'Forgotten',
    badToken: 'GitHub rejects this token. Has it expired, or is part of it missing?',
    notCollaborator: (repo) =>
      `GitHub won’t hand over the list for ${repo}. Most often the token doesn’t cover the repo: Repository access must be “Only select repositories” with this one ticked, not “Public repositories”. It also needs Contents: read and write, and you must be an admin or collaborator.`,
  },

  roll: {
    listing: (n) => `Copying the guest list, ${n} so far…`,
    naming: (a, b) => `Recognising people, ${a} / ${b}`,
    waiting: (t) => `GitHub asked for a breather. Continuing by myself at ${t}.`,
    stop: 'Stop',
    failed: (n) => `${n} people could not be looked up. They are marked “failed”, not counted as 0.`,
    retry: 'Try them again',
    truncated: 'GitHub only hands out the first 40,000 people. Later ones are missing.',
    paused: (n) => `Stopped with ${n} people to go. Everyone looked up so far is remembered.`,
    resume: 'Continue',
  },

  list: {
    all: 'All',
    magnitude: { 1: '1st magnitude', 2: '2nd', 3: '3rd', 4: '4th', 5: 'Faint' },
    rule: 'Magnitude is the higher of someone’s own stars and followers: 1st over 10,000, 2nd over 1,000, 3rd over 100, 4th over 10.',
    search: 'Find someone',
    sort: 'Sort by',
    byStars: 'Total stars',
    byFollowers: 'Followers',
    byRecent: 'Most recent',
    person: 'User',
    work: 'Best known for',
    failed: 'failed',
    pending: 'not yet',
    more: (n) => `Show ${n} more`,
    none: 'Nobody matches.',
    export: 'Export',
    locate: (who) => `Find ${who} in the sky`,
    brag: 'Go brag',
    copy: 'Copy',
    copied: 'Copied',
    bragCount: (repo, n) => `${repo} was starred by ${n} developers with over 1,000 stars or followers.`,
    bragName: (repo, who, stars) => `Even ${who} (${stars} stars) starred this one! (${repo})`,
    bragTotal: (n) => `Our stargazers have ${n} stars of their own, combined.`,
  },

  facts: {
    total: 'Stars',
    first: 'First one',
    peak: 'Brightest day',
    streak: 'Longest daily run',
    silence: 'Longest quiet spell',
    showers: 'Meteor showers',
    half: 'Half arrived in the last',
    days: (n) => `${n} days`,
    times: (n) => String(n),
    showersRule: 'A day with at least 4× the usual and no fewer than 5 new stars counts as one. All dates are UTC.',
    milestones: 'Milestones',
    monthly: 'Month by month',
    month: 'Month',
    added: 'New',
    running: 'Total',
    source: 'From GitHub’s public star history. People who took their star back are not in it.',
  },

  poster_: {
    title: 'Poster',
    save: 'Save image',
    line: (nights) => `This sky took ${nights} nights`,
    peak: (d, n) => `Brightest day  ${d}  +${n}`,
    first: (d) => `First star  ${d}`,
    mags: (a, b) => `1st magnitude ${a}    2nd ${b}`,
    making: 'Developing…',
  },
};

export const copies = { zh, en };
export const t = computed<Copy>(() => copies[lang.value]);
