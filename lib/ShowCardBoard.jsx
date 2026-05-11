"use client";
import { useEffect, useState } from "react";
import { supabase } from "./supabaseClient";

function predictionOptions(card) {
  if (/Match|Title/i.test(card.card_type || "") || card.participants?.length >= 2) {
    const first = card.participants?.[0] || "First listed side";
    const second = card.participants?.[1] || "Second listed side";
    return [
      { type: "Winner", picks: [`${first} wins`, `${second} wins`], multiplier: 2 },
      { type: "Match Length", picks: ["Over 10 minutes", "Under 10 minutes"], multiplier: 2 },
      { type: "Finish", picks: ["Clean finish", "Interference / DQ / No contest"], multiplier: 2 }
    ];
  }

  if (/Return|Surprise/i.test(card.card_type || "")) {
    return [
      { type: "Surprise", picks: ["Surprise happens", "No surprise"], multiplier: 3 },
      { type: "Segment Length", picks: ["Over 5 minutes", "Under 5 minutes"], multiplier: 2 }
    ];
  }

  return [
    { type: "Segment Outcome", picks: ["Physicality happens", "No physicality"], multiplier: 2 },
    { type: "Segment Length", picks: ["Over 5 minutes", "Under 5 minutes"], multiplier: 2 }
  ];
}

function manualToCard(item) {
  const participants = [item.participant_one, item.participant_two].filter(Boolean);
  const label = participants.length >= 2 ? `${participants[0]} vs ${participants[1]}` : (item.segment_title || item.notes || "Manual card item");
  const card = {
    id: `manual-${item.id}`,
    show: item.show_brand || "Raw",
    headline: label,
    display_label: label,
    card_type: item.card_type || "Match",
    participants,
    source: "Manual",
    link: "",
    pubDate: "",
    confidence: item.confidence || 100,
    manual: true,
    notes: item.notes || ""
  };
  card.markets = predictionOptions(card);
  return card;
}

export default function ShowCardBoard({ onWager, compact = false, leagueId = null }) {
  const [data,setData] = useState({ byShow: {}, cards: [] });
  const [active,setActive] = useState("Raw");
  const [loading,setLoading] = useState(true);

  function groupCards(cards) {
    return {
      Raw: cards.filter(c => c.show === "Raw"),
      SmackDown: cards.filter(c => c.show === "SmackDown"),
      NXT: cards.filter(c => c.show === "NXT"),
      PLE: cards.filter(c => c.show === "PLE"),
      Other: cards.filter(c => !["Raw","SmackDown","NXT","PLE"].includes(c.show))
    };
  }

  async function load() {
    setLoading(true);
    const res = await fetch("/api/show-cards", { cache: "no-store" }).then(r=>r.json()).catch(()=>({ byShow:{}, cards:[] }));
    let cards = res.cards || [];

    if (leagueId && supabase) {
      const manual = await supabase
        .from("manual_card_items")
        .select("*")
        .eq("league_id", leagueId)
        .eq("active", true)
        .order("created_at", { ascending: false });
      const manualCards = (manual.data || []).map(manualToCard);
      cards = [...manualCards, ...cards];
    }

    setData({ ...res, cards, byShow: groupCards(cards) });
    setLoading(false);
  }

  useEffect(() => { load(); }, [leagueId]);

  const tabs = ["Raw","SmackDown","PLE","NXT","Other"];
  const cards = (data.byShow?.[active] || []).slice(0, compact ? 4 : 12);

  return (
    <section className="live-panel">
      <div style={{display:"flex",justifyContent:"space-between",gap:12,alignItems:"center",flexWrap:"wrap"}}>
        <div>
          <strong><span className="status-dot"></span>Upcoming Matches & Segments</strong>
          <div className="small">Only bettable match and segment items are shown here. Manual card items appear first.</div>
        </div>
        <button style={{maxWidth:180}} onClick={load}>{loading ? "Loading..." : "Refresh"}</button>
      </div>

      <div className="menu-row" style={{marginTop:10}}>
        {tabs.map(t => (
          <button key={t} className={active===t ? "gold" : ""} onClick={() => setActive(t)}>
            {t} ({data.byShow?.[t]?.length || 0})
          </button>
        ))}
      </div>

      <section className="show-card-board">
        {cards.length === 0 && (
          <div className="show-card-match">
            <strong>No confirmed match or segment items found yet</strong>
            <p className="small">Check closer to showtime or add a manual card item.</p>
          </div>
        )}

        {cards.map(card => {
          const markets = predictionOptions(card);
          return (
            <div className="show-card-match" key={card.id}>
              <div className="match-main">
                <div>
                  <div className="kicker">{card.show} · {card.card_type} {card.manual ? "· Manual" : ""}</div>
                  <div className="match-vs">{card.display_label || card.headline}</div>
                  {card.notes && <p className="small">{card.notes}</p>}
                  <div className="match-meta">
                    <span className="source-pill">Confidence {card.confidence}%</span>
                    <span className="source-pill">{card.card_type}</span>
                    {card.manual && <span className="source-pill">Commissioner Added</span>}
                  </div>
                  <div className="card-confidence"><span style={{width:`${card.confidence}%`}}></span></div>
                </div>
              </div>

              {!compact && (
                <div className="bet-buttons">
                  {markets.map((m, idx) => (
                    <div className="card" key={idx}>
                      <strong>{m.type}</strong>
                      <p className="small">{m.picks.join(" / ")}</p>
                      <span className="badge">{m.multiplier}x</span>
                      {onWager && <button style={{marginTop:10}} onClick={() => onWager(card, m)}>Make Prediction</button>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </section>
    </section>
  );
}