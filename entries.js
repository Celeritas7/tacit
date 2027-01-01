// Everything tacit reads from or writes to the log. Row-level security limits it to the signed-in owner.
const TABLE = "psychology_incidents";
export const PAGE = 50;

const unwrap = ({ data, error }) => { if (error) throw error; return data; };

export const entries = (client) => ({
  page: async (from) => unwrap(await client.from(TABLE).select("*")
    .order("occurred_at", { ascending: false }).order("id").range(from, from + PAGE - 1)),
  get: async (id) => unwrap(await client.from(TABLE).select("*").eq("id", id).maybeSingle()),
  // The form picks the id, so trying again after a lost reply can't create a second copy.
  add: async (id, row) => unwrap(await client.from(TABLE).upsert({ id, ...row }).select().single()),
  change: async (id, row) => unwrap(await client.from(TABLE).update(row).eq("id", id).select().single()),
  remove: async (id) => unwrap(await client.from(TABLE).delete().eq("id", id)),
});

// The table needs a title, and the old Psychology app shows it. The form doesn't ask for one.
export function titleFor(row) {
  const named = [row.who, row.place].filter(Boolean).join(", ");
  const text = named || row.what_i_said || row.how_it_went || row.how_i_felt || row.next_time || "Entry";
  return text.length > 80 ? `${text.slice(0, 79)}…` : text;
}
