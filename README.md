# DoodleTogether4you

A small multiplayer drawing room app. People can join a random public room or enter a room code. Up to four people share the same live canvas.

## 1. Create the Supabase backend

1. Create a free project at https://supabase.com.
2. Open **SQL Editor**, paste all of `supabase.sql`, and run it.
3. In **Project Settings → API**, copy the Project URL and `anon` public key.
4. Copy `.env.example` to `.env` and fill in the two values.

The anon key is intended to be used in browser apps. Never put a Supabase `service_role` key in this project.

## 2. Run locally

Requires Node.js 18 or newer.

```bash
npm install
npm run dev
```

Open the local URL printed by Vite.

## 3. Deploy to Vercel

1. Push this folder to a GitHub repository.
2. In Vercel, import that repository.
3. Add environment variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
4. Deploy. Vite's default build command (`npm run build`) and output folder (`dist`) are already suitable.

## How it works

- **Random match:** finds the oldest waiting random room with space, or creates one.
- **Room code:** create a private room and share its six-character code, or join an existing code.
- **Live canvas:** drawing strokes are broadcast over Supabase Realtime Broadcast. New arrivals receive a snapshot from the room host.
- **Room size:** four participants maximum.

## Important production notes

This is a working starter, not a hardened public service. Before opening it widely, add authentication or signed guest identities, server-side matchmaking/room capacity enforcement (e.g. an Edge Function or RPC), rate limits, stale-member cleanup, content reporting, and stronger RLS policies. The permissive policies in `supabase.sql` are suitable only for testing and make room/member rows publicly readable and writable.
