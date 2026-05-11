const SOURCES = [
  ["Raw", "WWE Raw announced matches segments tonight card when:7d"],
  ["SmackDown", "WWE SmackDown announced matches segments tonight card when:7d"],
  ["PLE", "WWE upcoming PLE announced matches card when:30d"],
  ["Cageside Seats", "site:cagesideseats.com WWE announced match segment Raw SmackDown when:7d"],
  ["CBS Sports", "site:cbssports.com/wwe WWE announced match card when:14d"]
];

const GENERIC_PATTERNS = [
  /how to watch/i,
  /live stream/i,
  /ticket/i,
  /start time/i,
  /location/i,
  /preview \(\d/i,
  /where to watch/i,
  /channel/i,
  /date and time/i,
  /everything you need to know/i
];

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
  while (items.length < 30) {
    const start = lower.indexOf("<item>", searchFrom);
    if (start === -1) break;
    const end = lower.indexOf("</item>", start);
    if (end === -1) break;
    items.push(xml.slice(start, end + 7));
    searchFrom = end + 7;
  }
  return items;
}

function cleanTitle(title = "") {
  return title
    .replace(/ - [^-]+$/, "")
    .replace(/\s+/g, " ")
    .replace(/^WWE\s+/i, "")
    .trim();
}

function isGenericPreview(title = "") {
  return GENERIC_PATTERNS.some(rx => rx.test(title));
}

function guessShow(title, fallback) {
  if (/raw/i.test(title)) return "Raw";
  if (/smackdown/i.test(title)) return "SmackDown";
  if (/nxt/i.test(title)) return "NXT";
  if (/wrestlemania|summer ?slam|survivor series|royal rumble|money in the bank|crown jewel|elimination chamber|backlash|premium live event|PLE/i.test(title)) return "PLE";
  return fallback;
}

function classify(title) {
  if (/title|championship|champion/i.test(title)) return "Title Match";
  if (/return|surprise|mystery|debut|rumor/i.test(title)) return "Return / Surprise";
  if (/contract signing|promo|segment|face[- ]?to[- ]?face|confront|address|appears|appearance/i.test(title)) return "Segment";
  if (/vs\.?|versus|against|takes on|faces|will face|tag team|match/i.test(title)) return "Match";
  return "Show Note";
}

function confidence(title) {
  if (/official|announced|set for|will face|scheduled|card/i.test(title)) return 85;
  if (/preview|expected|tonight/i.test(title)) return 70;
  if (/rumor|could|report|spoiler/i.test(title)) return 45;
  return 55;
}

function extractNames(title) {
  let t = cleanTitle(title)
    .replace(/WWE|Raw|SmackDown|NXT|preview|results|tonight|match card|card|announced|set for/ig, "")
    .replace(/\([^)]*\)/g, "")
    .trim();

  const patterns = [
    /(.+?)\s+vs\.?\s+(.+)/i,
    /(.+?)\s+versus\s+(.+)/i,
    /(.+?)\s+against\s+(.+)/i,
    /(.+?)\s+takes on\s+(.+)/i,
    /(.+?)\s+faces\s+(.+)/i,
    /(.+?)\s+will face\s+(.+)/i
  ];

  for (const rx of patterns) {
    const m = t.match(rx);
    if (m && m[1] && m[2]) {
      return [m[1].trim(), m[2].trim()].map(x => x.replace(/[|:–—-].*$/, "").trim()).filter(Boolean).slice(0,2);
    }
  }
  return [];
}

function isBettable(title, cardType, participants) {
  if (isGenericPreview(title)) return false;
  if (participants.length >= 2) return true;
  if (/Segment|Return|Surprise|Title/i.test(cardType)) return true;
  if (/announced|set for|will face|faces|takes on|contract signing|promo|segment|returns?|debut|mystery/i.test(title)) return true;
  return false;
}

function displayLabel(title, participants, cardType) {
  if (participants.length >= 2) return `${participants[0]} vs ${participants[1]}`;
  let label = cleanTitle(title)
    .replace(/^Raw[:\s-]*/i, "")
    .replace(/^SmackDown[:\s-]*/i, "")
    .replace(/^NXT[:\s-]*/i, "")
    .replace(/preview.*$/i, "")
    .replace(/announced matches.*$/i, "")
    .trim();

  if (!label || label.length < 4) return cardType;
  return label;
}

function marketIdeas(card) {
  if (card.participants.length >= 2 || /Match|Title/i.test(card.card_type)) {
    const first = card.participants[0] || "First listed side";
    const second = card.participants[1] || "Second listed side";
    return [
      { type: "Winner Prediction", picks: [`${first} wins`, `${second} wins`], multiplier: 2 },
      { type: "Match Length", picks: ["Over 10 minutes", "Under 10 minutes"], multiplier: 2 },
      { type: "Finish Type", picks: ["Clean finish", "Interference / DQ / No contest"], multiplier: 2 }
    ];
  }

  if (/Return|Surprise/i.test(card.card_type)) {
    return [
      { type: "Surprise Prediction", picks: ["Surprise happens", "No surprise"], multiplier: 3 },
      { type: "Segment Length", picks: ["Over 5 minutes", "Under 5 minutes"], multiplier: 2 }
    ];
  }

  return [
    { type: "Segment Outcome", picks: ["Physicality happens", "No physicality"], multiplier: 2 },
    { type: "Segment Length", picks: ["Over 5 minutes", "Under 5 minutes"], multiplier: 2 }
  ];
}

async function fetchSource(kind, query) {
  const url = "https://news.google.com/rss/search?q=" + encodeURIComponent(query) + "&hl=en-US&gl=US&ceid=US:en";
  try {
    const res = await fetch(url, { next: { revalidate: 600 } });
    const xml = await res.text();
    return getItems(xml).slice(0, 10).map(item => {
      const title = getTag(item, "title");
      const clean = cleanTitle(title);
      const show = guessShow(clean, kind);
      const participants = extractNames(clean);
      const card_type = classify(clean);
      const label = displayLabel(clean, participants, card_type);
      const card = {
        id: Buffer.from((show + clean).slice(0,120)).toString("base64").replaceAll("=", "").slice(0,18),
        show,
        headline: clean,
        display_label: label,
        card_type,
        participants,
        source: getTag(item, "source") || kind,
        link: getTag(item, "link"),
        pubDate: getTag(item, "pubDate"),
        confidence: confidence(clean)
      };
      card.markets = marketIdeas(card);
      card.bettable = isBettable(clean, card_type, participants);
      return card;
    }).filter(x => x.headline && x.bettable);
  } catch {
    return [];
  }
}

export async function GET() {
  const all = [];
  for (const [kind, query] of SOURCES) {
    all.push(...await fetchSource(kind, query));
  }

  const seen = new Set();
  const cards = all.filter(card => {
    const key = (card.show + card.display_label + card.card_type).toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 30);

  const byShow = {
    Raw: cards.filter(c => c.show === "Raw"),
    SmackDown: cards.filter(c => c.show === "SmackDown"),
    NXT: cards.filter(c => c.show === "NXT"),
    PLE: cards.filter(c => c.show === "PLE"),
    Other: cards.filter(c => !["Raw","SmackDown","NXT","PLE"].includes(c.show))
  };

  return Response.json({
    updated_at: new Date().toISOString(),
    note: "Only bettable match/segment-style card items are shown. Generic preview/how-to-watch headlines are filtered out.",
    cards,
    byShow
  });
}