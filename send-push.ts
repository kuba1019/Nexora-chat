// Supabase Edge Function "send-push" — wysyła powiadomienie push po nowym wpisie w tabeli notifications lub direct_messages
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";

webpush.setVapidDetails(Deno.env.get("VAPID_SUBJECT")!, Deno.env.get("VAPID_PUBLIC")!, Deno.env.get("VAPID_PRIVATE")!);
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

Deno.serve(async (req) => {
  const payload = await req.json();
  const r = payload.record;
  if (!r) return new Response("ok");
  const isDM = payload.table === "direct_messages";
  const uid = isDM ? r.receiver_id : r.user_id;
  const body = isDM ? "Masz nową wiadomość prywatną 💌" : (r.content || "Nowe powiadomienie");
  const { data } = await sb.from("push_subscriptions").select("*").eq("user_id", uid);
  await Promise.all((data || []).map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify({ title: "NEXORA", body, url: "/" }));
    } catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) await sb.from("push_subscriptions").delete().eq("endpoint", s.endpoint);
    }
  }));
  return new Response("ok");
});
