import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import { Brush, Eraser, Users, Shuffle, Link2, Download, DoorOpen, Sparkles, Palette, Undo2, LogOut } from "lucide-react";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;
const COLORS = ["#202020", "#f05d5e", "#f6a623", "#f4d35e", "#52b788", "#36a3a8", "#4d79e6", "#9563d8", "#e76fba", "#ffffff"];
const newId = () => crypto.randomUUID();
const roomCode = () => Math.random().toString(36).slice(2, 8).toUpperCase();
const getNick = () => localStorage.getItem("dt4y-nick") || `Artist ${Math.floor(100 + Math.random() * 900)}`;

function App() {
  const [nickname, setNickname] = useState(getNick);
  const [nickInput, setNickInput] = useState(getNick);
  const [roomInput, setRoomInput] = useState("");
  const [roomId, setRoomId] = useState("");
  const [members, setMembers] = useState([]);
  const [onlineCount, setOnlineCount] = useState(0);
  const [status, setStatus] = useState("home");
  const [notice, setNotice] = useState("");
  const [color, setColor] = useState(COLORS[0]);
  const [tool, setTool] = useState("brush");
  const [brushSize, setBrushSize] = useState(5);
  const [busy, setBusy] = useState(false);
  const canvasRef = useRef(null);
  const drawingRef = useRef(false);
  const lastPointRef = useRef(null);
  const channelRef = useRef(null);
  const roomRef = useRef("");
  const memberId = useMemo(() => {
    let id = localStorage.getItem("dt4y-member-id");
    if (!id) { id = newId(); localStorage.setItem("dt4y-member-id", id); }
    return id;
  }, []);

  const notify = (message) => { setNotice(message); window.setTimeout(() => setNotice(""), 3200); };
  
useEffect(() => {
  if (!supabase) return;

  const channel = supabase.channel("doodle-global-online");

  channel.on("presence", { event: "sync" }, () => {
    const users = channel.presenceState();
    setOnlineCount(
      Object.values(users).reduce((total, list) => total + list.length, 0)
    );
  });

  channel.subscribe(async (status) => {
    if (status === "SUBSCRIBED") {
      await channel.track({ user_id: memberId });
    }
  });

  return () => {
    supabase.removeChannel(channel);
  };
}, [memberId]);
  const fitCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const old = document.createElement("canvas");
    old.width = canvas.width; old.height = canvas.height;
    old.getContext("2d").drawImage(canvas, 0, 0);
    canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);
    ctx.fillStyle = "#fffefa"; ctx.fillRect(0, 0, rect.width, rect.height);
    if (old.width && old.height) ctx.drawImage(old, 0, 0, old.width, old.height, 0, 0, rect.width, rect.height);
  }, []);

  useEffect(() => {
    if (status !== "room") return;
    fitCanvas();
    const onResize = () => fitCanvas();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [status, fitCanvas]);

  const canvasPoint = (event) => {
    const rect = canvasRef.current.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  const paintSegment = useCallback((from, to, stroke) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.strokeStyle = stroke.tool === "eraser" ? "#fffefa" : stroke.color;
    ctx.lineWidth = stroke.size * (stroke.tool === "eraser" ? 3 : 1);
    ctx.beginPath(); ctx.moveTo(from.x, from.y); ctx.lineTo(to.x, to.y); ctx.stroke();
    ctx.restore();
  }, []);

  const sendStroke = useCallback((payload) => {
    channelRef.current?.send({ type: "broadcast", event: "stroke", payload });
  }, []);

  const startDrawing = (event) => {
    if (status !== "room") return;
    event.preventDefault();
    const point = canvasPoint(event);
    drawingRef.current = true; lastPointRef.current = point;
    canvasRef.current?.setPointerCapture?.(event.pointerId);
    const dot = { x: point.x + 0.01, y: point.y + 0.01 };
    const stroke = { color, size: brushSize, tool };
    paintSegment(point, dot, stroke);
    sendStroke({ from: point, to: dot, ...stroke, memberId });
  };
  const moveDrawing = (event) => {
    if (!drawingRef.current || !lastPointRef.current) return;
    const point = canvasPoint(event);
    const from = lastPointRef.current;
    const stroke = { color, size: brushSize, tool };
    paintSegment(from, point, stroke);
    sendStroke({ from, to: point, ...stroke, memberId });
    lastPointRef.current = point;
  };
  const stopDrawing = () => { drawingRef.current = false; lastPointRef.current = null; };

  const broadcastSnapshot = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !channelRef.current) return;
    const image = canvas.toDataURL("image/jpeg", 0.72);
    channelRef.current.send({ type: "broadcast", event: "snapshot", payload: { image } });
  }, []);

  const loadRoom = async (id, isRandom) => {
    if (!supabase) { notify("Connect Supabase first — see README.md."); return; }
    setBusy(true);
    try {
      let { data: room, error } = await supabase.from("doodle_rooms").select("*").eq("id", id).maybeSingle();
      if (error) throw error;
      if (!room) {
        const result = await supabase.from("doodle_rooms").insert({ id, status: "waiting", is_random: isRandom }).select().single();
        if (result.error) throw result.error;
        room = result.data;
      }
      const { data: existing, error: membersError } = await supabase.from("doodle_members").select("*").eq("room_id", id);
      if (membersError) throw membersError;
      const active = (existing || []).filter(m => m.id !== memberId);
      if (active.length >= 4) throw new Error("This room is full. Try another room.");
      await supabase.from("doodle_members").delete().eq("id", memberId);
      const joined = await supabase.from("doodle_members").insert({ id: memberId, room_id: id, nickname, last_seen: new Date().toISOString() });
      if (joined.error) throw joined.error;
      roomRef.current = id; setRoomId(id); setMembers([...active, { id: memberId, nickname }]); setStatus("room");
      const channel = supabase.channel(`doodle-room-${id}`, { config: { broadcast: { self: false } } });
      channel.on("broadcast", { event: "stroke" }, ({ payload }) => {
        if (payload.memberId !== memberId) paintSegment(payload.from, payload.to, payload);
      });
      channel.on("broadcast", { event: "snapshot" }, ({ payload }) => {
        if (!payload?.image || !canvasRef.current) return;
        const img = new Image();
        img.onload = () => {
          const c = canvasRef.current, ctx = c?.getContext("2d");
          if (!c || !ctx) return;
          const dpr = window.devicePixelRatio || 1, rect = c.getBoundingClientRect();
          ctx.save(); ctx.scale(dpr, dpr); ctx.drawImage(img, 0, 0, rect.width, rect.height); ctx.restore();
        };
        img.src = payload.image;
      });
      channel.on("broadcast", { event: "member-joined" }, ({ payload }) => {
        setMembers(prev => prev.some(m => m.id === payload.id) ? prev : [...prev, payload].slice(0, 4));
        if (payload.id !== memberId) window.setTimeout(broadcastSnapshot, 350);
      });
      channel.on("broadcast", { event: "member-left" }, ({ payload }) => setMembers(prev => prev.filter(m => m.id !== payload.id)));
      channelRef.current = channel;
      await channel.subscribe(async (channelStatus) => {
        if (channelStatus === "SUBSCRIBED") {
          await channel.send({ type: "broadcast", event: "member-joined", payload: { id: memberId, nickname } });
          if (active.length) window.setTimeout(broadcastSnapshot, 500);
        }
      });
      await supabase.from("doodle_rooms").update({ status: "active" }).eq("id", id);
    } catch (error) {
      notify(error.message || "Could not join this room.");
      setStatus("home");
    } finally { setBusy(false); }
  };

  const randomMatch = async () => {
    if (!supabase) { notify("Connect Supabase first — see README.md."); return; }
    setBusy(true);
    try {
      const { data: rooms, error } = await supabase.from("doodle_rooms").select("id").eq("is_random", true).eq("status", "waiting").order("created_at", { ascending: true }).limit(30);
      if (error) throw error;
      let chosen = null;
      for (const room of rooms || []) {
        const { count, error: countError } = await supabase.from("doodle_members").select("*", { count: "exact", head: true }).eq("room_id", room.id);
        if (!countError && count < 4) { chosen = room.id; break; }
      }
      if (!chosen) {
        chosen = roomCode();
        const { error: createError } = await supabase.from("doodle_rooms").insert({ id: chosen, status: "waiting", is_random: true });
        if (createError) throw createError;
      }
      setBusy(false);
      await loadRoom(chosen, true);
    } catch (error) { setBusy(false); notify(error.message || "Matchmaking failed."); }
  };

  const createPrivate = async () => {
    if (!supabase) { notify("Connect Supabase first — see README.md."); return; }
    const id = roomCode();
    const { error } = await supabase.from("doodle_rooms").insert({ id, status: "waiting", is_random: false });
    if (error) { notify(error.message); return; }
    await loadRoom(id, false);
  };
  const joinPrivate = async () => {
    const id = roomInput.trim().toUpperCase();
    if (!id) return;
    await loadRoom(id, false);
  };

  const leaveRoom = async () => {
    const id = roomRef.current;
    try {
      channelRef.current?.send({ type: "broadcast", event: "member-left", payload: { id: memberId } });
      await supabase?.from("doodle_members").delete().eq("id", memberId);
      await supabase?.removeChannel(channelRef.current);
    } catch {}
    channelRef.current = null; roomRef.current = ""; setRoomId(""); setMembers([]); setStatus("home");
  };

  useEffect(() => {
    if (status !== "room" || !supabase || !roomId) return;
    const refresh = async () => {
      const { data } = await supabase.from("doodle_members").select("*").eq("room_id", roomId);
      if (data) setMembers(data.slice(0, 4));
    };
    refresh();
    const sub = supabase.channel(`members-${roomId}`).on("postgres_changes", { event: "*", schema: "public", table: "doodle_members", filter: `room_id=eq.${roomId}` }, refresh).subscribe();
    const heartbeat = window.setInterval(() => supabase.from("doodle_members").update({ last_seen: new Date().toISOString() }).eq("id", memberId), 20000);
    return () => { window.clearInterval(heartbeat); supabase.removeChannel(sub); };
  }, [status, roomId, memberId]);

  const download = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement("a");
    link.download = `doodletogether-${roomId || "art"}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  };
  const clearCanvas = () => {
    const canvas = canvasRef.current, ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const dpr = window.devicePixelRatio || 1;
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = "#fffefa"; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.restore();
    channelRef.current?.send({ type: "broadcast", event: "clear", payload: {} });
    notify("Canvas cleared on this device. (Shared clear is coming soon.)");
  };

  if (status === "room") return <main className="app room-app">
    <header className="topbar"><a className="brand" href="#" onClick={e => {e.preventDefault(); leaveRoom();}}><span className="brand-mark"><Sparkles size={19}/></span>DoodleTogether<span className="brand-light">4you</span></a><div className="room-meta"><span className="live-dot"/> LIVE ROOM <b>{roomId}</b><button className="copy-btn" onClick={() => navigator.clipboard.writeText(roomId)}><Link2 size={14}/> Copy code</button></div><button className="leave-btn" onClick={leaveRoom}><LogOut size={16}/> Leave</button></header>
    <section className="room-heading"><div><p className="eyebrow">THE COLLABORATIVE CANVAS</p><h1>Make something <em>together.</em></h1><p className="subheading">Every line is a little piece of the group masterpiece.</p></div><div className="avatars"><div className="avatar-stack">{members.slice(0,4).map((m,i)=><span key={m.id} className={`avatar avatar-${i}`}>{(m.nickname || "?").slice(0,1).toUpperCase()}</span>)}</div><span>{members.length}/4 artists here</span></div></section>
    <section className="studio">
      <div className="toolbar">
        <div className="tool-group"><button className={tool==="brush"?"tool active":"tool"} onClick={()=>setTool("brush")} title="Brush"><Brush size={18}/></button><button className={tool==="eraser"?"tool active":"tool"} onClick={()=>setTool("eraser")} title="Eraser"><Eraser size={18}/></button></div>
        <div className="tool-separator"/>
        <div className="color-palette">{COLORS.map(c=><button key={c} aria-label={`Color ${c}`} onClick={()=>{setColor(c);setTool("brush");}} className={`swatch ${color===c && tool==="brush"?"selected":""}`} style={{background:c}}/>)}</div>
        <div className="tool-separator"/>
        <label className="size-control"><span>SIZE</span><input type="range" min="2" max="24" value={brushSize} onChange={e=>setBrushSize(Number(e.target.value))}/><b>{brushSize}px</b></label>
        <div className="toolbar-spacer"/>
        <button className="icon-action" onClick={clearCanvas} title="Clear canvas"><Undo2 size={17}/></button>
        <button className="download-btn" onClick={download}><Download size={16}/> Save artwork</button>
      </div>
      <div className="canvas-wrap"><canvas ref={canvasRef} onPointerDown={startDrawing} onPointerMove={moveDrawing} onPointerUp={stopDrawing} onPointerCancel={stopDrawing} onPointerLeave={stopDrawing}/><span className="canvas-hint">YOUR SHARED CANVAS · DRAW ANYWHERE</span></div>
    </section>
    <footer className="room-footer"><span><Users size={15}/> Be kind. Make cool stuff.</span><span>Room code <b>{roomId}</b> · Share it with friends</span></footer>
    {notice && <div className="toast">{notice}</div>}
  </main>;

  return <main className="app home-app">
    <nav className="topbar"><a className="brand" href="#"><span className="brand-mark"><Sparkles size={19}/></span>DoodleTogether<span className="brand-light">4you</span></a><span className="nav-note">A little more creative, together.</span><a className="nav-link" href="#how">How it works <span>↗</span></a></nav>
    👥 {onlineCount} people online
    <section className="hero">
      <div className="hero-copy"><div className="pill"><span className="live-dot"/> 4 PEOPLE · 1 CANVAS · INFINITE IDEAS</div><h1>Good things<br/>happen when<br/>we <em>draw together.</em></h1><p className="hero-text">Meet a few friendly strangers or invite your favourite people. One shared canvas, four creative minds, and absolutely no pressure to be good at art.</p><div className="hero-cta"><button className="primary-btn" disabled={busy} onClick={randomMatch}><Shuffle size={17}/>{busy?"Finding artists…":"Find random artists"}</button><span className="cta-note">Jump into a room of up to 4</span></div><div className="or-line"><span/> OR JOIN YOUR PEOPLE <span/></div>
        <div className="room-actions"><button className="secondary-btn" disabled={busy} onClick={createPrivate}><Sparkles size={17}/> Create a room</button><div className="join-box"><input value={roomInput} onChange={e=>setRoomInput(e.target.value.toUpperCase().slice(0,6))} placeholder="ENTER CODE" maxLength={6}/><button onClick={joinPrivate} disabled={busy || roomInput.trim().length<4}>Join <span>→</span></button></div></div>
        <div className="name-field"><label htmlFor="nickname">YOUR DISPLAY NAME</label><input id="nickname" value={nickInput} maxLength={18} onChange={e=>setNickInput(e.target.value)} onBlur={()=>{const v=nickInput.trim()||getNick();setNickname(v);localStorage.setItem("dt4y-nick",v);}} onKeyDown={e=>{if(e.key==="Enter"){const v=nickInput.trim()||getNick();setNickname(v);localStorage.setItem("dt4y-nick",v);e.currentTarget.blur();}}}/></div>
      </div>
      <div className="hero-art"><div className="art-note note-one">✳ made by many</div><div className="art-note note-two">♡ no experience needed</div><div className="paper"><svg viewBox="0 0 500 500" role="img" aria-label="Playful collaborative doodle illustration"><path d="M45 330 C90 240 135 250 170 310 S250 410 300 300 S400 210 455 280" fill="none" stroke="#f06b58" strokeWidth="12" strokeLinecap="round"/><path d="M75 115 C110 40 180 70 180 135 C180 195 95 210 80 150" fill="none" stroke="#4c83e8" strokeWidth="12" strokeLinecap="round"/><path d="M250 80 L275 150 L350 155 L290 200 L310 275 L250 230 L190 275 L210 200 L150 155 L225 150Z" fill="#f3ca52" stroke="#262626" strokeWidth="5" strokeLinejoin="round"/><circle cx="390" cy="100" r="35" fill="#8bc6a1" stroke="#262626" strokeWidth="5"/><path d="M365 100 Q390 70 415 100 Q390 130 365 100Z" fill="none" stroke="#262626" strokeWidth="4"/><path d="M100 390 Q150 330 200 390 T300 390" fill="none" stroke="#a47ad6" strokeWidth="11" strokeLinecap="round"/><path d="M390 360 l8 25 26 2 -20 15 7 25 -21 -14 -21 14 7 -25 -20 -15 26 -2Z" fill="#f2a0c7" stroke="#262626" strokeWidth="4"/><path d="M75 260 l8 16 18 2 -14 12 4 18 -16 -9 -16 9 4 -18 -14 -12 18 -2Z" fill="#f3ca52" stroke="#262626" strokeWidth="3"/></svg><div className="paper-caption">a masterpiece in progress <span>✦</span></div></div><div className="floating-sticker sticker-a">☺</div><div className="floating-sticker sticker-b">✿</div><div className="scribble">draw<br/>your<br/>world ↗</div></div>
    </section>
    <section id="how" className="how-section"><div className="section-kicker">THREE LITTLE STEPS</div><h2>Easy as <em>one, two, doodle.</em></h2><div className="steps"><article><span className="step-number">01</span><div className="step-icon peach"><Shuffle/></div><h3>Find your people</h3><p>Get matched with random artists, or create a room and invite friends with a simple code.</p></article><article><span className="step-number">02</span><div className="step-icon yellow"><Palette/></div><h3>Make a little magic</h3><p>Draw on the same live canvas. Pick your colours, swap brushes, and watch ideas come together.</p></article><article><span className="step-number">03</span><div className="step-icon green"><Download/></div><h3>Keep the memory</h3><p>Save your group's creation as an image. Every masterpiece has a story behind it.</p></article></div></section>
    <footer className="home-footer"><a className="brand" href="#"><span className="brand-mark"><Sparkles size={16}/></span>DoodleTogether<span className="brand-light">4you</span></a><span>Made for the joy of making things together. ✳</span></footer>
    {!supabase && <div className="setup-banner">Backend setup needed: follow the quick Supabase steps in <b>README.md</b> to enable real multiplayer rooms.</div>}
    {notice && <div className="toast">{notice}</div>}
  </main>;
}

export default App;
