"use client";
import { useEffect, useState } from "react";
import { supabase } from "../../../../lib/supabaseClient";
import { AppShell, PlayerBanner, AppHeader } from "../../../../lib/ui";
import ShowCardBoard from "../../../../lib/ShowCardBoard";

export default function CardBuilderPage({ params }) {
  const [items,setItems] = useState([]);
  const [msg,setMsg] = useState("");
  const [form,setForm] = useState({
    show_brand:"Raw",
    card_type:"Match",
    participant_one:"",
    participant_two:"",
    segment_title:"",
    notes:"",
    confidence:100
  });

  useEffect(() => { load(); }, []);

  async function load() {
    const { data, error } = await supabase
      .from("manual_card_items")
      .select("*")
      .eq("league_id", params.leagueId)
      .order("created_at", { ascending:false });
    if (error) return setMsg(error.message);
    setItems(data || []);
  }

  async function addItem() {
    if (form.card_type === "Match" || form.card_type === "Title Match") {
      if (!form.participant_one.trim() || !form.participant_two.trim()) return setMsg("For matches, add both sides.");
    } else {
      if (!form.segment_title.trim()) return setMsg("For segments, add a segment title.");
    }

    const { error } = await supabase.from("manual_card_items").insert({
      league_id: params.leagueId,
      show_brand: form.show_brand,
      card_type: form.card_type,
      participant_one: form.participant_one.trim() || null,
      participant_two: form.participant_two.trim() || null,
      segment_title: form.segment_title.trim() || null,
      notes: form.notes.trim() || null,
      confidence: Number(form.confidence) || 100,
      active: true
    });

    if (error) return setMsg(error.message);
    setMsg("Card item added.");
    setForm({ show_brand:"Raw", card_type:"Match", participant_one:"", participant_two:"", segment_title:"", notes:"", confidence:100 });
    await load();
  }

  async function toggleActive(item) {
    await supabase.from("manual_card_items").update({ active: !item.active }).eq("id", item.id);
    await load();
  }

  async function deleteItem(item) {
    if (!confirm("Delete this manual card item?")) return;
    await supabase.from("manual_card_items").delete().eq("id", item.id);
    await load();
  }

  function label(item) {
    if (item.participant_one && item.participant_two) return `${item.participant_one} vs ${item.participant_two}`;
    return item.segment_title || item.notes || "Manual item";
  }

  return (
    <main className="page">
      <AppShell leagueId={params.leagueId}>
        <PlayerBanner />
        <AppHeader eyebrow="Commissioner tool" title="Manual Card Builder">
          Add confirmed or expected matches and segments manually. These items appear on the betting page and can be used for predictions.
        </AppHeader>

        <section className="grid-2">
          <div className="card">
            <div className="kicker">Add Card Item</div>
            <h2>Match or Segment</h2>

            <div className="two">
              <select value={form.show_brand} onChange={e=>setForm({...form,show_brand:e.target.value})}>
                <option>Raw</option>
                <option>SmackDown</option>
                <option>NXT</option>
                <option>PLE</option>
                <option>Other</option>
              </select>
              <select value={form.card_type} onChange={e=>setForm({...form,card_type:e.target.value})}>
                <option>Match</option>
                <option>Title Match</option>
                <option>Segment</option>
                <option>Promo</option>
                <option>Return / Surprise</option>
              </select>
            </div>

            {(form.card_type === "Match" || form.card_type === "Title Match") ? (
              <div className="two" style={{marginTop:10}}>
                <input placeholder="Side 1 / Superstar 1" value={form.participant_one} onChange={e=>setForm({...form,participant_one:e.target.value})}/>
                <input placeholder="Side 2 / Superstar 2" value={form.participant_two} onChange={e=>setForm({...form,participant_two:e.target.value})}/>
              </div>
            ) : (
              <input style={{marginTop:10}} placeholder="Segment title, ex: Cody addresses The Rock" value={form.segment_title} onChange={e=>setForm({...form,segment_title:e.target.value})}/>
            )}

            <textarea style={{marginTop:10}} placeholder="Notes, stipulation, source reminder, or betting context" value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})}/>
            <input style={{marginTop:10}} type="number" placeholder="Confidence %" value={form.confidence} onChange={e=>setForm({...form,confidence:e.target.value})}/>
            <button style={{marginTop:10}} onClick={addItem}>Add to Card</button>
            {msg && <p className="small">{msg}</p>}
          </div>

          <div className="card">
            <div className="kicker">Current Manual Items</div>
            <h2>{items.length} Items</h2>
            <p className="small">Deactivate items you want to hide without deleting them.</p>
            <section className="list">
              {items.map(item => (
                <div className="row" key={item.id}>
                  <strong>{label(item)}</strong>
                  <div className="small">{item.show_brand} · {item.card_type} · Confidence {item.confidence}% · {item.active ? "Active" : "Hidden"}</div>
                  {item.notes && <div className="tiny">{item.notes}</div>}
                  <div className="two" style={{marginTop:10}}>
                    <button onClick={() => toggleActive(item)}>{item.active ? "Hide" : "Show"}</button>
                    <button className="danger" onClick={() => deleteItem(item)}>Delete</button>
                  </div>
                </div>
              ))}
            </section>
          </div>
        </section>

        <ShowCardBoard leagueId={params.leagueId} />
      </AppShell>
    </main>
  );
}