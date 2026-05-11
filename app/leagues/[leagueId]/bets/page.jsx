"use client";
import { useEffect, useState } from "react";
import { getPlayer, supabase } from "../../../../lib/supabaseClient";
import { AppShell, PlayerBanner, AppHeader, StatTile } from "../../../../lib/ui";
import { money, stock } from "../../../../lib/game";
import ShowCardBoard from "../../../../lib/ShowCardBoard";

export default function BetsPage({ params }) {
  const [league,setLeague] = useState(null);
  const [member,setMember] = useState(null);
  const [members,setMembers] = useState({});
  const [bets,setBets] = useState([]);
  const [markets,setMarkets] = useState([]);
  const [lockStatus,setLockStatus] = useState({});
  const [msg,setMsg] = useState("");
  const [form,setForm] = useState({
    bet_type:"Match Result",
    event_label:"",
    creator_pick:"",
    line_text:"",
    stake_type:"tko",
    stake_tko:1,
    stake_cash:10000,
    payout_multiplier:2
  });

  useEffect(() => { load(); loadMarkets(); }, []);

  async function load() {
    const player = getPlayer();

    const lg = await supabase.from("leagues").select("*").eq("id", params.leagueId).single();
    setLeague(lg.data || null);

    const mem = await supabase.from("league_members").select("*").eq("league_id", params.leagueId).eq("player_key", player.id).single();
    setMember(mem.data || null);

    const allMembers = await supabase.from("league_members").select("*").eq("league_id", params.leagueId);
    const map = {};
    (allMembers.data || []).forEach(m => map[m.player_key] = m.display_name);
    setMembers(map);

    const b = await supabase.from("prediction_bets").select("*").eq("league_id", params.leagueId).order("created_at", { ascending:false });
    setBets(b.data || []);
  }

  async function loadMarkets() {
    const data = await fetch("/api/generated-markets", { cache:"no-store" }).then(r=>r.json()).catch(()=>({markets:[]}));
    setMarkets(data.markets || []);
    setLockStatus(data.lock_status || {});
  }

  function name(key) {
    if (!key) return league?.mode === "solo" ? "The House" : "Player";
    return members[key] || "Player";
  }

  function stakeLabel(bet) {
    if (bet.stake_type === "cash") return money(bet.stake_cash || 0);
    return `${stock(bet.stake_tko || 0)} TKO`;
  }

  async function createBet(custom = form, marketKind = "player", opponentKey = null) {
    const player = getPlayer();
    if (!member) return setMsg("Join the league first.");
    if (!custom.event_label?.trim() || !custom.creator_pick?.trim()) return setMsg("Event and pick are required.");

    const stakeType = custom.stake_type || "tko";
    const stakeTko = Number(custom.stake_tko) || 0;
    const stakeCash = Number(custom.stake_cash) || 0;

    if (stakeType === "tko") {
      if (stakeTko <= 0) return setMsg("TKO stake must be at least 1.");
      if ((Number(member.tko_shares) || 0) < stakeTko) return setMsg("Not enough TKO shares.");
    } else {
      if (stakeCash <= 0) return setMsg("Cash stake must be greater than 0.");
      if ((Number(member.cash) || 0) < stakeCash) return setMsg("Not enough fantasy cash.");
    }

    const status = marketKind === "house" ? "accepted" : "open";

    const { error } = await supabase.from("prediction_bets").insert({
      league_id: params.leagueId,
      creator_player_key: player.id,
      opponent_player_key: opponentKey,
      bet_type: custom.bet_type,
      event_label: custom.event_label.trim(),
      creator_pick: custom.creator_pick.trim(),
      opponent_pick: marketKind === "house" ? "House / field" : null,
      line_text: custom.line_text?.trim() || "",
      stake_tko: stakeType === "tko" ? stakeTko : 0,
      stake_cash: stakeType === "cash" ? stakeCash : 0,
      stake_type: stakeType,
      payout_multiplier: Number(custom.payout_multiplier) || 2,
      market_source: custom.market_source || null,
      market_kind: marketKind,
      status,
      accepted_at: marketKind === "house" ? new Date().toISOString() : null
    });

    if (error) return setMsg(error.message);

    if (stakeType === "tko") {
      await supabase.from("league_members").update({ tko_shares: Number(member.tko_shares || 0) - stakeTko }).eq("id", member.id);
    } else {
      await supabase.from("league_members").update({ cash: Number(member.cash || 0) - stakeCash }).eq("id", member.id);
    }

    setForm({ bet_type:"Match Result", event_label:"", creator_pick:"", line_text:"", stake_type:"tko", stake_tko:1, stake_cash:10000, payout_multiplier:2 });
    setMsg(marketKind === "house" ? "Solo wager placed against the house." : "Prediction market posted.");
    await load();
  }

  async function acceptBet(bet) {
    const player = getPlayer();
    if (!member) return setMsg("Join the league first.");
    if (bet.creator_player_key === player.id) return setMsg("You cannot accept your own bet.");
    if (bet.status !== "open") return setMsg("This bet is not open.");

    const opponentPick = prompt("Your pick / prediction?");
    if (!opponentPick) return;

    if (bet.stake_type === "cash") {
      const stake = Number(bet.stake_cash) || 0;
      if ((Number(member.cash) || 0) < stake) return setMsg("Not enough fantasy cash.");
      await supabase.from("league_members").update({ cash: Number(member.cash || 0) - stake }).eq("id", member.id);
    } else {
      const stake = Number(bet.stake_tko) || 0;
      if ((Number(member.tko_shares) || 0) < stake) return setMsg("Not enough TKO shares.");
      await supabase.from("league_members").update({ tko_shares: Number(member.tko_shares || 0) - stake }).eq("id", member.id);
    }

    const { error } = await supabase.from("prediction_bets").update({
      opponent_player_key: player.id,
      opponent_pick: opponentPick,
      status: "accepted",
      accepted_at: new Date().toISOString()
    }).eq("id", bet.id);

    if (error) return setMsg(error.message);
    setMsg("Bet accepted. Stakes are locked.");
    await load();
  }

  async function cancelBet(bet) {
    const player = getPlayer();
    if (bet.creator_player_key !== player.id) return setMsg("Only the creator can cancel this open bet.");
    if (bet.status !== "open") return setMsg("Only open bets can be cancelled.");

    await refundPlayer(bet.creator_player_key, bet);

    await supabase.from("prediction_bets").update({ status:"cancelled", result_note:"Cancelled and refunded." }).eq("id", bet.id);
    setMsg("Bet cancelled and refunded.");
    await load();
  }

  async function refundPlayer(playerKey, bet) {
    const m = await supabase.from("league_members").select("*").eq("league_id", params.leagueId).eq("player_key", playerKey).single();
    if (!m.data) return;

    if (bet.stake_type === "cash") {
      await supabase.from("league_members").update({ cash: Number(m.data.cash || 0) + Number(bet.stake_cash || 0) }).eq("id", m.data.id);
    } else {
      await supabase.from("league_members").update({ tko_shares: Number(m.data.tko_shares || 0) + Number(bet.stake_tko || 0) }).eq("id", m.data.id);
    }
  }

  async function payWinner(playerKey, bet, house = false) {
    const m = await supabase.from("league_members").select("*").eq("league_id", params.leagueId).eq("player_key", playerKey).single();
    if (!m.data) return;

    const multiplier = Number(bet.payout_multiplier || 2);
    if (bet.stake_type === "cash") {
      const payout = Math.floor(Number(bet.stake_cash || 0) * multiplier);
      await supabase.from("league_members").update({ cash: Number(m.data.cash || 0) + payout }).eq("id", m.data.id);
    } else {
      const payout = Number(bet.stake_tko || 0) * multiplier;
      await supabase.from("league_members").update({ tko_shares: Number(m.data.tko_shares || 0) + payout }).eq("id", m.data.id);
    }
  }

  async function resolveBet(bet, result) {
    const player = getPlayer();
    const isHouse = bet.market_kind === "house";
    if (!isHouse && bet.creator_player_key !== player.id) return setMsg("For player-vs-player bets, only the creator can resolve for now.");
    if (bet.status !== "accepted") return setMsg("Only accepted bets can be resolved.");

    let winnerKey = null;
    let note = "";

    if (result === "creator") {
      winnerKey = bet.creator_player_key;
      note = isHouse ? "Your prediction won against the house." : "Creator prediction won.";
      await payWinner(winnerKey, bet, isHouse);
    } else if (result === "opponent") {
      winnerKey = bet.opponent_player_key;
      note = isHouse ? "House won. Stake lost." : "Opponent prediction won.";
      if (!isHouse && winnerKey) await payWinner(winnerKey, bet, false);
    } else {
      note = "Push/no contest. Stake refunded.";
      await refundPlayer(bet.creator_player_key, bet);
      if (!isHouse && bet.opponent_player_key) await refundPlayer(bet.opponent_player_key, bet);
    }

    await supabase.from("prediction_bets").update({
      status:"resolved",
      winner_player_key:winnerKey,
      result_note:note,
      resolved_at:new Date().toISOString()
    }).eq("id", bet.id);

    setMsg("Bet resolved.");
    await load();
  }


  function marketLocked(market) {
    return !!market?.lock?.locked;
  }


  function createFromShowCard(card, market) {
    const pick = prompt(`Your pick for ${market.type}:\n${market.picks.join(" OR ")}`, market.picks[0]);
    if (!pick) return;
    const stakeType = prompt("Wager type: cash or tko?", "cash");
    if (!stakeType || !["cash","tko"].includes(stakeType.toLowerCase())) return setMsg("Use cash or tko.");
    const amount = Number(prompt(stakeType.toLowerCase() === "cash" ? "Cash wager amount?" : "TKO wager amount?", stakeType.toLowerCase() === "cash" ? "10000" : "1") || 0);
    if (!amount) return;

    return createBet({
      bet_type: market.type,
      event_label: card.display_label || (card.participants?.length >= 2 ? `${card.participants[0]} vs ${card.participants[1]}` : card.headline),
      creator_pick: pick,
      line_text: `${card.show} · ${card.card_type} · ${card.headline}`,
      stake_type: stakeType.toLowerCase(),
      stake_tko: stakeType.toLowerCase() === "tko" ? amount : 0,
      stake_cash: stakeType.toLowerCase() === "cash" ? amount : 0,
      payout_multiplier: market.multiplier || 2,
      market_source: card.link || card.source || null
    }, "house", null);
  }

  function wagerFromMarket(market, pick, stakeType) {
    if (marketLocked(market)) return setMsg(`Betting locked for ${market.kind}. Betting locks 1 hour before showtime.`);
    const stake = stakeType === "cash"
      ? Number(prompt("Cash wager amount?", "10000") || 0)
      : Number(prompt("TKO wager amount?", "1") || 0);

    if (!stake) return;

    return createBet({
      bet_type: market.bet_type,
      event_label: market.event_label,
      creator_pick: pick,
      line_text: market.line_text,
      stake_type: stakeType,
      stake_tko: stakeType === "tko" ? stake : 0,
      stake_cash: stakeType === "cash" ? stake : 0,
      payout_multiplier: market.payout_multiplier || 2,
      market_source: market.link || market.source || null
    }, "house", null);
  }

  const open = bets.filter(b=>b.status==="open").length;
  const active = bets.filter(b=>b.status==="accepted").length;
  const resolved = bets.filter(b=>b.status==="resolved").length;

  return (
    <main className="page">
      <AppShell leagueId={params.leagueId}>
        <PlayerBanner />
        <AppHeader eyebrow="Fantasy wagers only" title="Prediction Markets">
          Wager fantasy cash or TKO stock on generated Raw, SmackDown, and PLE markets. Solo leagues bet against the house; multiplayer can bet player-vs-player.
        </AppHeader>

        <section className="grid-4">
          <StatTile label="Cash" value={money(member?.cash || 0)} detail="Fantasy bankroll" />
          <StatTile label="TKO" value={stock(member?.tko_shares || 0)} detail="Stock wager power" />
          <StatTile label="Open" value={open} detail="Player markets" />
          <StatTile label="Active" value={active} detail="Locked wagers" live={active>0} />
        </section>

        <ShowCardBoard leagueId={params.leagueId} onWager={createFromShowCard} />

        <section className="card" style={{marginTop:16}}>
          <div className="kicker">Generated Markets</div>
          <h2>Raw, SmackDown & PLE Props</h2>
          <p className="small">Generated from upcoming card information. Choose a winner, match length, segment length, or show prop, then wager cash or TKO.</p>
          <button onClick={loadMarkets}>Refresh Generated Markets</button>
        </section>

        <section className="grid-3">
          {["Raw","SmackDown","PLE"].map(k => (
            <div className="card" key={k}>
              <div className="kicker">{k}</div>
              <strong>{lockStatus[k]?.label || "Checking..."}</strong>
              <p className="small">{lockStatus[k]?.lock_rule || lockStatus[k]?.note || "Automatic lock check."}</p>
              {lockStatus[k]?.current_et && <div className="tiny">Current: {lockStatus[k].current_et}</div>}
              {lockStatus[k]?.show_time_et && <span className={lockStatus[k]?.locked ? "badge-dark" : "badge-live"}>{lockStatus[k]?.locked ? "Locked" : "Open"}</span>}
            </div>
          ))}
        </section>

        <section className="list">
          {markets.map((m, idx) => (
            <div className="market" key={m.market_id || idx}>
              <div className="kicker">{m.kind} · {m.bet_type}</div><span className={marketLocked(m) ? "badge-dark" : "badge-live"}>{marketLocked(m) ? "Betting Locked" : (m.lock?.label || "Open")}</span>
              <strong>{m.event_label}</strong>
              <p className="small">{m.line_text}</p>
              <div className="grid-2">
                {(m.pick_suggestions || []).map(pick => (
                  <div className="card" key={pick}>
                    <strong>{pick}</strong>
                    <div className="small">Payout: {m.payout_multiplier || 2}x</div>
                    <div className="two" style={{marginTop:10}}>
                      <button disabled={marketLocked(m)} onClick={() => wagerFromMarket(m, pick, "cash")}>{marketLocked(m) ? "Locked" : "Wager Cash"}</button>
                      <button disabled={marketLocked(m)} onClick={() => wagerFromMarket(m, pick, "tko")}>{marketLocked(m) ? "Locked" : "Wager TKO"}</button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </section>

        <section className="grid-2">
          <div>
            <div className="section-title"><h2>Your / League Bets</h2><span className="badge">{bets.length}</span></div>
            <section className="list">
              {bets.map(bet => (
                <div className="market" key={bet.id}>
                  <div className="market-grid">
                    <div>
                      <div className="kicker">{bet.bet_type} · {bet.status} · {bet.market_kind || "player"}</div>
                      <strong>{bet.event_label}</strong>
                      <div className="small">{name(bet.creator_player_key)}: {bet.creator_pick}</div>
                      {bet.opponent_player_key && <div className="small">{name(bet.opponent_player_key)}: {bet.opponent_pick}</div>}
                      {bet.line_text && <div className="tiny">Line: {bet.line_text}</div>}
                    </div>
                    <div><span className="badge">{stakeLabel(bet)}</span></div>
                  </div>
                  {bet.result_note && <p className="small">{bet.result_note}</p>}
                  {bet.status === "open" && <div className="two" style={{marginTop:10}}><button onClick={() => acceptBet(bet)}>Accept</button><button className="danger" onClick={() => cancelBet(bet)}>Cancel</button></div>}
                  {bet.status === "accepted" && <div className="grid-3" style={{marginTop:10}}><button onClick={() => resolveBet(bet, "creator")}>{bet.market_kind === "house" ? "My Pick Won" : "Creator Won"}</button><button onClick={() => resolveBet(bet, "opponent")}>{bet.market_kind === "house" ? "My Pick Lost" : "Opponent Won"}</button><button onClick={() => resolveBet(bet, "push")}>Push</button></div>}
                </div>
              ))}
            </section>
          </div>

          <div className="slip">
            <div className="kicker">Custom Market</div>
            <h2>Create Player Bet</h2>
            <p className="small">For multiplayer leagues, post a custom market for another player to accept.</p>
            <select value={form.bet_type} onChange={e=>setForm({...form,bet_type:e.target.value})}>
              <option>Match Result</option>
              <option>Match Length</option>
              <option>Title Change</option>
              <option>Surprise Return</option>
              <option>Promo / Segment</option>
              <option>Show Opener / Main Event</option>
              <option>Custom Prop</option>
            </select>
            <input style={{marginTop:10}} placeholder="Event / match" value={form.event_label} onChange={e=>setForm({...form,event_label:e.target.value})}/>
            <input style={{marginTop:10}} placeholder="Your pick" value={form.creator_pick} onChange={e=>setForm({...form,creator_pick:e.target.value})}/>
            <input style={{marginTop:10}} placeholder="Line/details" value={form.line_text} onChange={e=>setForm({...form,line_text:e.target.value})}/>
            <select style={{marginTop:10}} value={form.stake_type} onChange={e=>setForm({...form,stake_type:e.target.value})}>
              <option value="tko">TKO Stock</option>
              <option value="cash">Fantasy Cash</option>
            </select>
            {form.stake_type === "tko" ? <input style={{marginTop:10}} type="number" placeholder="TKO stake" value={form.stake_tko} onChange={e=>setForm({...form,stake_tko:e.target.value})}/> : <input style={{marginTop:10}} type="number" placeholder="Cash stake" value={form.stake_cash} onChange={e=>setForm({...form,stake_cash:e.target.value})}/>}
            <button style={{marginTop:10}} onClick={() => createBet(form, "player", null)}>Post Player Market</button>
            {msg && <p className="small">{msg}</p>}
          </div>
        </section>
      </AppShell>
    </main>
  );
}