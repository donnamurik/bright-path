import type { MessageFilters } from "@/lib/messages";

/** The Message Log's address with these filters (and a page, or a "checked" note), e.g. /admin/messages?channel=sms&page=2 */
export function messageLogLink(
  f: Pick<MessageFilters, "channel" | "group" | "from" | "to">,
  extra: { page?: number; checked?: string } = {},
): string {
  const params = new URLSearchParams();
  if (f.channel) params.set("channel", f.channel);
  if (f.group) params.set("status", f.group);
  if (f.from) params.set("from", f.from);
  if (f.to) params.set("to", f.to);
  if (extra.page && extra.page > 1) params.set("page", String(extra.page));
  if (extra.checked) params.set("checked", extra.checked);
  const query = params.toString();
  return query ? `/admin/messages?${query}` : "/admin/messages";
}
