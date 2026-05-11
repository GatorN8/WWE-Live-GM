function decodeHtml(value = "") {
  return value
    .replaceAll("<![CDATA[", "")
    .replaceAll("]]>", "")
    .replaceAll("&amp;", "&")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">");
}

function getTag(block = "", tagName = "") {
  const open = "<" + tagName;
  const close = "</" + tagName + ">";
  const lower = block.toLowerCase();
  const start = lower.indexOf(open.toLowerCase());
  if (start === -1) return "";
  const openEnd = block.indexOf(">", start);
  if (openEnd === -1) return "";
  const end = lower.indexOf(close.toLowerCase(), openEnd);
  if (end === -1) return "";
  return decodeHtml(block.slice(openEnd + 1, end).trim());
}

function getItems(xml = "") {
  const items = [];
  const lower = xml.toLowerCase();
  let searchFrom = 0;
  while (items.length < 24) {
    const start = lower.indexOf("<item>", searchFrom);
    if (start === -1) break;
    const end = lower.indexOf("</item>", start);
    if (end === -1) break;
    items.push(xml.slice(start, end + 7));
    searchFrom = end + 7;
  }
  return items;
}

const FEEDS = [
  ["Raw", "WWE Raw preview matches card tonight when:7d"],
  ["SmackDown", "WWE SmackDown preview matches card tonight when:7d"],
  ["PLE", "WWE upcoming PLE match card premium live event when:30d"]
];

const SHOWS = {
  Raw: { weekday: 1, hourET: 20, label: "Monday Night Raw" },
  SmackDown: { weekday: 5, hourET: 20, label: "Friday Night SmackDown" }
};

function etParts() {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    weekday: "short",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  });
  const parts = Object.fromEntries(fmt.formatToParts(new Date()).map(p => [p.type, p.value]));
  const dowMap = { Sun:0, Mon:1, Tue:2, Wed:3, Thu:4, Fri:5, Sat:6 };
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    dow: dowMap[parts.weekday],
    label: `${parts.weekday} ${parts.month}/${parts.day}/${parts.year} ${parts.hour}:${parts.minute} ET`
  };
}

function showLock(kind) {
  const show = SHOWS[kind];
  if (!show) {
    return {
      locked: false,
      label: "No automatic lock",
      note: "PLE betting should be commissioner-reviewed because PLE times vary."
    };
  }

  const now = etParts();
  const nowMs = Date.UTC(now.year, now.month - 1, now.day, now.hour, now.minute);
  let daysUntil = (show.weekday - now.dow + 7) % 7;
  const todayShowMs = Date.UTC(now.year, now.month - 1, now.day, show.hourET, 0);

  if (daysUntil === 0 && nowMs > todayShowMs + 4 * 60 * 60 * 1000) daysUntil = 7;

  const showMs = Date.UTC(now.year, now.month - 1, now.day + daysUntil, show.hourET, 0);
  const lockMs = showMs - 60 * 60 * 1000;
  const unlockMs = showMs + 4 * 60 * 60 * 1000;
  const locked = nowMs >= lockMs && nowMs <= unlockMs;
  const minutesUntilLock = Math.round((lockMs - nowMs) / 60000);
  const minutesUntilShow = Math.round((showMs - nowMs) / 60000);

  return {
    locked,
    show_label: show.label,
    current_et: now.label,
    show_time_et: "8:00 PM ET",
    lock_rule: "Betting locks 1 hour before showtime and stays locked through the show.",
    minutes_until_lock: minutesUntilLock,
    minutes_until_show: minutesUntilShow,
    label: locked ? "Locked" : minutesUntilLock > 0 ? `Locks in ${minutesUntilLock} minutes` : "Open"
  };
}

function cleanTitle(title = "") {
  return title.replace(/ - [^-]+$/, "").replace(/\s+/g, " ").trim();
}

function makeMarketsFromHeadline(kind, item) {
  const title = cleanTitle(item.title);
  const source = item.source || "News";
  const link = item.link || "";
  const lock = showLock(kind);
  const markets = [];

  markets.push({
    market_id: `${kind}-${Buffer.from(title).toString("base64").slice(0,12)}-result`,
    event_label: title,
    bet_type: "Match Result / Show Prop",
    pick_suggestions: ["Favorite / advertised result happens", "Upset / advertised result does not happen"],
    line_text: "Choose the result you expect.",
    source,
    link,
    kind,
    payout_multiplier: 2,
    lock
  });

  markets.push({
    market_id: `${kind}-${Buffer.from(title).toString("base64").slice(0,12)}-length`,
    event_label: title,
    bet_type: "Match Length",
    pick_suggestions: ["Over 10 minutes", "Under 10 minutes"],
    line_text: "Predict the match or segment length.",
    source,
    link,
    kind,
    payout_multiplier: 2,
    lock
  });

  if (/title|champion|championship/i.test(title)) {
    markets.push({
      market_id: `${kind}-${Buffer.from(title).toString("base64").slice(0,12)}-title`,
      event_label: title,
      bet_type: "Title Change",
      pick_suggestions: ["Title changes hands", "Champion retains"],
      line_text: "Predict the title result.",
      source,
      link,
      kind,
      payout_multiplier: 3,
      lock
    });
  }

  if (/return|surprise|mystery|rumor|debut/i.test(title)) {
    markets.push({
      market_id: `${kind}-${Buffer.from(title).toString("base64").slice(0,12)}-return`,
      event_label: title,
      bet_type: "Surprise Return",
      pick_suggestions: ["Return/debut happens", "No return/debut"],
      line_text: "Predict whether the surprise happens.",
      source,
      link,
      kind,
      payout_multiplier: 3,
      lock
    });
  }

  return markets;
}

async function fetchFeed(kind, query) {
  const url = "https://news.google.com/rss/search?q=" + encodeURIComponent(query) + "&hl=en-US&gl=US&ceid=US:en";
  try {
    const res = await fetch(url, { next: { revalidate: 900 } });
    const xml = await res.text();
    const items = getItems(xml).slice(0, 6).map(item => ({
      title: getTag(item, "title"),
      link: getTag(item, "link"),
      source: getTag(item, "source"),
      pubDate: getTag(item, "pubDate")
    })).filter(x => x.title);

    return items.flatMap(item => makeMarketsFromHeadline(kind, item));
  } catch {
    return [];
  }
}

export async function GET() {
  const all = [];
  for (const [kind, query] of FEEDS) {
    all.push(...await fetchFeed(kind, query));
  }

  const seen = new Set();
  const markets = all.filter(m => {
    const key = `${m.bet_type}-${m.event_label}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 30);

  return Response.json({
    updated_at: new Date().toISOString(),
    lock_status: {
      Raw: showLock("Raw"),
      SmackDown: showLock("SmackDown"),
      PLE: showLock("PLE")
    },
    note: "Generated fantasy markets from current preview/news headlines. Betting locks 1 hour before Raw and SmackDown.",
    markets
  });
}