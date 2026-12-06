/**
 * lib/message-templates.ts — ready-made wishes / invitations. Client-safe.
 * Use {name} for the recipient; the other {variables} are filled in from the form.
 */

export type TemplateCategory = {
  id: string
  label: string
  emoji: string
  /** Extra fields shown in the form for this category, besides the recipient's name. */
  fields: { key: string; label: string; placeholder: string }[]
  templates: { id: string; label: string; body: string }[]
}

export const TEMPLATE_CATEGORIES: TemplateCategory[] = [
  {
    id: "birthday",
    label: "Birthday wishes",
    emoji: "🎂",
    fields: [{ key: "sender", label: "From", placeholder: "Your name or team" }],
    templates: [
      {
        id: "warm",
        label: "Warm & short",
        body: "Happy Birthday, {name}! 🎉 Wishing you a day filled with joy, laughter and everything you love. Have a wonderful year ahead!\n\n— {sender}",
      },
      {
        id: "formal",
        label: "Formal",
        body: "Dear {name}, warm birthday greetings from all of us. May the year ahead bring you good health, success and happiness.\n\nBest regards,\n{sender}",
      },
      {
        id: "fun",
        label: "Fun",
        body: "Another year older, still awesome! 🥳🎈 Happy Birthday, {name}! Eat the cake, make a wish, and enjoy every second.\n\n— {sender}",
      },
    ],
  },
  {
    id: "event",
    label: "Event invitation",
    emoji: "📅",
    fields: [
      { key: "event", label: "Event", placeholder: "Annual Day 2026" },
      { key: "date", label: "Date", placeholder: "15 Dec 2026" },
      { key: "time", label: "Time", placeholder: "6:00 PM" },
      { key: "venue", label: "Venue", placeholder: "Grand Hall, Hyderabad" },
      { key: "sender", label: "From", placeholder: "Your name or team" },
    ],
    templates: [
      {
        id: "standard",
        label: "Standard invite",
        body: "Hi {name}, you're invited to {event}! 📅 {date} at {time}\n📍 {venue}\n\nWe'd love to see you there. Please reply to confirm.\n\n— {sender}",
      },
      {
        id: "formal",
        label: "Formal invite",
        body: "Dear {name},\n\nYou are cordially invited to {event} on {date} at {time}, at {venue}.\n\nYour presence would be our honour. Kindly confirm your attendance.\n\nRegards,\n{sender}",
      },
      {
        id: "reminder",
        label: "Reminder",
        body: "Reminder ⏰ {name}, {event} is on {date} at {time}, {venue}. See you there!\n\n— {sender}",
      },
    ],
  },
  {
    id: "party",
    label: "Party welcome",
    emoji: "🥳",
    fields: [
      { key: "event", label: "Party / occasion", placeholder: "Rooftop Get-together" },
      { key: "venue", label: "Venue", placeholder: "Terrace, Jubilee Hills" },
      { key: "time", label: "Time", placeholder: "7:30 PM" },
      { key: "sender", label: "From", placeholder: "Your name or team" },
    ],
    templates: [
      {
        id: "welcome",
        label: "Welcome",
        body: "Welcome, {name}! 🥳 So glad you could make it to {event}. Food, music and good company are waiting at {venue}. Enjoy the evening!\n\n— {sender}",
      },
      {
        id: "invite",
        label: "Come party",
        body: "Hey {name}! 🎊 We're throwing {event} at {venue}, starting {time}. Bring your best mood — it's going to be a blast!\n\n— {sender}",
      },
    ],
  },
  {
    id: "festival",
    label: "Festival greetings",
    emoji: "🪔",
    fields: [
      { key: "festival", label: "Festival", placeholder: "Diwali" },
      { key: "sender", label: "From", placeholder: "Your name or team" },
    ],
    templates: [
      {
        id: "greeting",
        label: "Greeting",
        body: "Dear {name}, wishing you and your family a very happy {festival}! 🪔✨ May this festival bring light, love and prosperity into your life.\n\n— {sender}",
      },
    ],
  },
  {
    id: "thanks",
    label: "Thank you",
    emoji: "🙏",
    fields: [
      { key: "reason", label: "Thanks for", placeholder: "joining us at the launch" },
      { key: "sender", label: "From", placeholder: "Your name or team" },
    ],
    templates: [
      {
        id: "thanks",
        label: "Thank you",
        body: "Hi {name}, thank you so much for {reason}. It truly meant a lot to us. 🙏\n\n— {sender}",
      },
    ],
  },
  {
    id: "custom",
    label: "Custom / AI written",
    emoji: "✨",
    fields: [],
    templates: [{ id: "blank", label: "Blank", body: "Hi {name}, " }],
  },
]

export function renderTemplate(body: string, values: Record<string, string>): string {
  return body.replace(/\{(\w+)\}/g, (match, key: string) => {
    const value = values[key]
    return value && value.trim() ? value.trim() : match
  })
}

export type Recipient = { name: string; contact: string }

/** Parses "Name, contact" lines. A line with only a contact uses an empty name. */
export function parseRecipients(text: string): Recipient[] {
  const seen = new Set<string>()
  const out: Recipient[] = []
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line) continue
    const parts = line.split(/[,\t;|]/).map((p) => p.trim())
    let name = ""
    let contact = ""
    if (parts.length >= 2) {
      name = parts[0]
      contact = parts.slice(1).join("").trim() || parts[1]
    } else {
      contact = parts[0]
    }
    if (!contact) continue
    const key = contact.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push({ name, contact })
  }
  return out
}
