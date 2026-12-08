
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";

const publicKey = Deno.env.get("VAPID_PUBLIC_KEY")!;
const privateKey = Deno.env.get("VAPID_PRIVATE_KEY")!;
const subject = Deno.env.get("VAPID_SUBJECT")!;
const webhookSecret = Deno.env.get("PUSH_WEBHOOK_SECRET")!;

const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const db = createClient(supabaseUrl, serviceRoleKey);

webpush.setVapidDetails(subject, publicKey, privateKey);

function messageBody(record: any): string {
const type = record.message_type || "text";
const content = String(record.content || "");

if (type === "image") return "Wysłano zdjęcie";
if (type === "audio") return "Wysłano wiadomość głosową";
if (type === "gif" || content.startsWith("[GIF]")) {
return "Wysłano GIF";
}

return content.substring(0, 120) || "Nowa wiadomość";
}

Deno.serve(async (req) => {
if (req.method !== "POST") {
return new Response("Method not allowed", { status: 405 });
}

if (req.headers.get("x-push-webhook-secret") !== webhookSecret) {
return new Response("Unauthorized", { status: 401 });
}

try {
const payload = await req.json();

if (payload.type !== "INSERT") {
return Response.json({ ignored: true });
}

const table = payload.table;
const record = payload.record;

if (
!record ||
![
"direct_messages",
"private_messages",
"messages",
"notifications"
].includes(table)
) {
return Response.json({ ignored: true });
}

const senderId =
table === "notifications"
? record.actor_id
: table === "messages"
? record.user_id
: record.sender_id;

let recipientIds: string[] = [];
let roomName = "";

// WIADOMOŚCI PRYWATNE
if (table === "direct_messages") {
recipientIds = [record.receiver_id];
}

// POWIADOMIENIA
if (table === "notifications") {
recipientIds = [record.user_id];
}

// PRYWATNE ROZMOWY
if (table === "private_messages") {
const { data: conversation, error } = await db
.from("private_conversations")
.select("user1_id,user2_id")
.eq("id", record.conversation_id)
.maybeSingle();

if (error) throw error;

if (conversation) {
if (record.sender_id === conversation.user1_id) {
recipientIds = [conversation.user2_id];
} else if (record.sender_id === conversation.user2_id) {
recipientIds = [conversation.user1_id];
}
}
}

// CZAT GŁÓWNY I POKOJE TEMATYCZNE
if (table === "messages") {
const { data: members, error } = await db
.from("room_members")
.select("user_id")
.eq("room_id", record.room_id);

if (error) throw error;

recipientIds = (members || []).map((m: any) => m.user_id);

const { data: room, error: roomError } = await db
.from("rooms")
.select("name")
.eq("id", record.room_id)
.maybeSingle();

if (roomError) throw roomError;

roomName = room?.name || "Pokój";
}

// USUNIĘCIE NADAWCY I DUPLIKATÓW
recipientIds = [
...new Set(
recipientIds.filter(
(id) => id && id !== senderId
)
)
];

if (recipientIds.length === 0) {
const result = {
success: true,
table,
recipients: 0,
subscriptions: 0,
sent: 0,
failed: 0,
expired: 0,
reason: "No recipients"
};

console.log("NEXORA PUSH RESULT:", JSON.stringify(result));

return Response.json(result);
}

// POBRANIE NAZWY NADAWCY
let senderName = "Użytkownik";

if (senderId) {
const { data: profile } = await db
.from("profiles")
.select("nickname")
.eq("id", senderId)
.maybeSingle();

senderName = profile?.nickname || senderName;
}

// POBRANIE SUBSKRYPCJI
const { data: subscriptions, error: subError } = await db
.from("push_subscriptions")
.select("user_id,endpoint,p256dh,auth")
.in("user_id", recipientIds);

if (subError) throw subError;

let sent = 0;
let failed = 0;
const expired: string[] = [];

const content = messageBody(record);

let title = "NEXORA";
const body = content;

if (table === "direct_messages") {
title = `${senderName} napisał(a) do Ciebie`;
}

if (table === "private_messages") {
title = `${senderName} napisał(a) do Ciebie`;
}

if (table === "messages") {
title = `${senderName} • ${roomName}`;
}

if (table === "notifications") {
title = `NEXORA • ${senderName}`;
}

// Kieruj użytkownika do właściwej sekcji NEXORY po kliknięciu powiadomienia.
const pushUrl = table === "notifications" ? "/?nx=notifications" : table === "messages" ? "/?nx=rooms" : "/?nx=private";
// WYSYŁANIE PUSH
await Promise.allSettled(
(subscriptions || []).map(async (sub: any) => {
const subscription = {
endpoint: sub.endpoint,
keys: {
p256dh: sub.p256dh,
auth: sub.auth
}
};

try {
await webpush.sendNotification(
subscription,
JSON.stringify({
title,
body,
url: pushUrl
}),
{ TTL: 60 * 60 }
);

sent++;
} catch (error: any) {
failed++;

if (
error?.statusCode === 404 ||
error?.statusCode === 410
) {
expired.push(sub.endpoint);
}

console.error(
"Push send error:",
error?.statusCode || error?.message || error
);
}
})
);

// USUWANIE NIEAKTUALNYCH SUBSKRYPCJI
if (expired.length > 0) {
const { error: deleteError } = await db
.from("push_subscriptions")
.delete()
.in("endpoint", expired);

if (deleteError) {
console.error(
"Subscription cleanup error:",
deleteError
);
}
}

// WYNIK DIAGNOSTYCZNY
const result = {
success: true,
table,
recipients: recipientIds.length,
subscriptions: subscriptions?.length || 0,
sent,
failed,
expired: expired.length
};

console.log(
"NEXORA PUSH RESULT:",
JSON.stringify(result)
);

return Response.json(result);

} catch (error) {
console.error("send-push error:", error);

return Response.json(
{
success: false,
error: String(error)
},
{ status: 500 }
);
}
});
