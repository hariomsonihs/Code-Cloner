const CORS_ORIGIN = "https://code-cloner-admin.vercel.app";

function setCors(res) {
  res.setHeader("Access-Control-Allow-Origin", CORS_ORIGIN);
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
}

function buildAbsoluteUrl(rawUrl) {
  const s = String(rawUrl || "").trim();
  if (!s) return "https://code-cloner.vercel.app/";
  if (/^https?:\/\//i.test(s)) return s;
  return `https://code-cloner.vercel.app/${s.replace(/^\/+/, "")}`;
}

export default async function handler(req, res) {
  setCors(res);
  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).end();

  try {
    const { initializeApp, getApps, cert } = await import("firebase-admin/app");
    const { getFirestore } = await import("firebase-admin/firestore");
    const { getMessaging } = await import("firebase-admin/messaging");

    if (!getApps().length) {
      const sa = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
      sa.private_key = sa.private_key.replace(/\\n/g, "\n");
      initializeApp({ credential: cert(sa) });
    }

    const body = req.body || {};
    const {
      mode,
      notifId,
      title,
      message = "",
      category,
      type = "articles",
      docId,
      icon = "",
      imageUrl = "",
      url: customUrl = "",
      linkLabel = "",
      targetType = "all",
      targetUid = "",
      targetEmail = "",
      targetName = "",
      priority = "normal",
      isCustom = false,
      senderName = "",
    } = body;

    if (!title) return res.status(400).json({ error: "title required" });

    const db = getFirestore();
    const resolvedUrl = customUrl || (docId ? `read.html?type=${encodeURIComponent(type)}&id=${encodeURIComponent(docId)}` : "");
    const fcmOnly = mode === "fcm_only";
    let savedDocId = notifId || "";

    // 1. Firestore mein save karo (skip if admin already wrote the doc and passed mode: "fcm_only")
    if (!fcmOnly) {
      const docRef = await db.collection("notifications").add({
        title,
        message,
        category: category || type,
        type: isCustom ? "custom" : type,
        icon,
        imageUrl,
        url: resolvedUrl,
        linkLabel,
        targetType,
        targetUid,
        targetEmail,
        targetName,
        priority,
        isCustom: Boolean(isCustom),
        senderName,
        read: false,
        createdAt: new Date(),
      });
      savedDocId = docRef.id;
    }

    // 2. FCM tokens fetch karo (filter by uid/email if targeted to an individual user)
    let tokenDocs = [];
    if (targetType === "user" && (targetUid || targetEmail)) {
      if (targetUid) {
        const snap = await db.collection("fcm_tokens").where("uid", "==", targetUid).get();
        tokenDocs = snap.docs;
      }
      if (!tokenDocs.length && targetEmail) {
        const snap = await db.collection("fcm_tokens").where("email", "==", targetEmail).get();
        tokenDocs = snap.docs;
      }
    } else {
      const tokensSnap = await db.collection("fcm_tokens").get();
      tokenDocs = tokensSnap.docs;
    }

    const tokens = [...new Set(tokenDocs.map((d) => d.data().token).filter(Boolean))];
    if (!tokens.length) {
      return res.json({ sent: 0, saved: !fcmOnly, notifId: savedDocId, message: "No matching web subscribers" });
    }

    // 3. FCM push bhejo
    const messaging = getMessaging();
    let sent = 0;
    let failed = 0;

    const notifTitle = icon ? `${icon} ${title}` : (isCustom ? title : "Code Cloner 🚀");
    const notifBody = isCustom ? (message || category || "New notification from Code Cloner") : title;
    const absoluteLink = buildAbsoluteUrl(resolvedUrl);

    const chunks = [];
    for (let i = 0; i < tokens.length; i += 500) chunks.push(tokens.slice(i, i + 500));

    for (const chunk of chunks) {
      try {
        const notificationPayload = { title: notifTitle, body: notifBody };
        if (imageUrl && /^https?:\/\//i.test(imageUrl)) {
          notificationPayload.imageUrl = imageUrl;
        }

        const webNotification = {
          title: notifTitle,
          body: notifBody,
          icon: "/code_cloner_logo.jpeg",
          badge: "/code_cloner_logo.jpeg",
        };
        if (imageUrl && /^https?:\/\//i.test(imageUrl)) {
          webNotification.image = imageUrl;
        }

        const result = await messaging.sendEachForMulticast({
          tokens: chunk,
          notification: notificationPayload,
          data: {
            notifId: String(savedDocId || ""),
            url: String(resolvedUrl || ""),
            type: String(isCustom ? "custom" : type || ""),
            category: String(category || ""),
            message: String(message || "").slice(0, 800),
            icon: String(icon || ""),
            imageUrl: String(imageUrl || ""),
            linkLabel: String(linkLabel || ""),
            priority: String(priority || "normal"),
            isCustom: isCustom ? "true" : "false",
          },
          webpush: {
            notification: webNotification,
            fcmOptions: { link: absoluteLink },
          },
        });
        sent += result.successCount;
        failed += result.failureCount;

        // Invalid tokens clean karo
        const invalid = result.responses
          .map((r, i) => (!r.success ? chunk[i] : null))
          .filter(Boolean);
        for (const t of invalid) {
          const snap = await db.collection("fcm_tokens").where("token", "==", t).get();
          snap.forEach((d) => d.ref.delete());
        }
      } catch (fcmErr) {
        console.warn("FCM chunk error:", fcmErr.message);
        failed += chunk.length;
      }
    }

    res.json({ sent, failed, saved: !fcmOnly, notifId: savedDocId });
  } catch (e) {
    console.error("send-notification error:", e.message);
    res.status(500).json({ error: e.message });
  }
}
