
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";

const publicKey = Deno.env.get("VAPID_PUBLIC_KEY");
const privateKey = Deno.env.get("VAPID_PRIVATE_KEY");
const subject = Deno.env.get("VAPID_SUBJECT");
const supabaseUrl = Deno.env.get("SUPABASE_URL");
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const webhookSecret = Deno.env.get("PUSH_WEBHOOK_SECRET");

if (
  !publicKey || !privateKey || !subject ||
  !supabaseUrl || !serviceRoleKey || !webhookSecret
) {
  throw new Error("Brak wymaganych sekretów konfiguracji push.");
}

webpush.setVapidDetails(subject, publicKey, privateKey);

const sb = createClient(supabaseUrl, serviceRoleKey);

export default {
  async fetch(req: Request): Promise<Response> {
    if (req.method !== "POST") {
      return new Response("Method not allowed", { status: 405 });
    }

    if (req.headers.get("x-push-webhook-secret") !== webhookSecret) {
      return new Response("Unauthorized", { status: 401 });
    }

    try {
      const payload = await req.json();
      const record = payload.record;

      if (!record) {
        return new Response("No record", { status: 400 });
      }

      const isDM = payload.table === "direct_messages";
      const isNotification = payload.table === "notifications";

      if (!isDM && !isNotification) {
        return new Response("Unsupported table", { status: 400 });
      }

      const userId = isDM ? record.receiver_id : record.user_id;

      if (!userId) {
        return new Response("No recipient", { status: 400 });
      }

      const body = isDM
        ? "Masz nową wiadomość prywatną 💌"
        : "Masz nowe powiadomienie";

      const { data, error } = await sb
        .from("push_subscriptions")
        .select("endpoint,p256dh,auth")
        .eq("user_id", userId);

      if (error) throw error;

      await Promise.all((data || []).map(async (subscription) => {
        try {
          await webpush.sendNotification(
            {
              endpoint: subscription.endpoint,
              keys: {
                p256dh: subscription.p256dh,
                auth: subscription.auth
              }
            },
            JSON.stringify({
              title: "NEXORA",
              body,
              url: "/"
            })
          );
        } catch (e) {
          const statusCode = (e as { statusCode?: number })?.statusCode;

          if (statusCode === 404 || statusCode === 410) {
            await sb.from("push_subscriptions")
              .delete()
              .eq("endpoint", subscription.endpoint);
          } else {
            console.error("Push error:", e);
          }
        }
      }));

      return new Response("ok");
    } catch (e) {
      console.error("send-push error:", e);
      return new Response("Internal error", { status: 500 });
    }
  }
};
