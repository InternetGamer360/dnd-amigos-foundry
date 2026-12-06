// D&D Amigos Connector — scripts/util.js
//
// The few small helpers every part of the module uses, in one place. No Foundry state is
// touched at import time, so any script can import this without ordering worries.

export const MODULE_ID = 'dnd-amigos-connector';

/** Text made safe to put into HTML. */
export const esc = (s) => foundry.utils.escapeHTML(String(s ?? ''));

/** A localized string, with {placeholders} filled in when data is given. */
export const t = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));

/** The journal folder every journal this module makes goes in (Party Journal, Session Recaps, NPCs, Places). */
export const JOURNAL_FOLDER = 'D&D Amigos';

/** The "D&D Amigos" journal folder, made if it doesn't exist and this user may make it; else null. */
export async function journalFolder() {
  const found = game.folders?.find?.((f) => f.type === 'JournalEntry' && f.name === JOURNAL_FOLDER);
  if (found || !game.user.isGM) return found ?? null;
  try {
    return await Folder.create({ name: JOURNAL_FOLDER, type: 'JournalEntry' });
  } catch (err) {
    console.warn('dnd-amigos-connector | could not make the D&D Amigos journal folder', err);
    return null;
  }
}

/** JournalEntry.create, but in the "D&D Amigos" folder. */
export async function createModuleJournal(data) {
  const folder = await journalFolder();
  return JournalEntry.create(folder ? { ...data, folder: folder.id } : data);
}

/**
 * The step bar at the top of each "Finish tonight's session" window (GM): 1 Check the page,
 * 2 Nethys writes, 3 Post, 4 Send to website. `active` is the current step (1-4); earlier
 * steps show as done.
 */
export function stepBar(active) {
  const steps = [1, 2, 3, 4].map((n) => {
    const cls = n < active ? 'is-done' : n === active ? 'is-active' : '';
    const mark = n < active ? '<i class="fa-solid fa-check"></i>' : n;
    return `<li class="${cls}"><span class="dnd-amigos-step-num">${mark}</span>${esc(t(`DNDAMIGOS.Finish.Step${n}`))}</li>`;
  });
  return `<ol class="dnd-amigos-steps">${steps.join('')}</ol>`;
}

/** The world's PF2e Party actor (PF2e's own "active party", else the first party), or null. */
export function getParty() {
  return game.actors?.party ?? game.actors?.find?.((a) => a.type === 'party') ?? null;
}

/** 12345 (copper) -> "123 gp 4 sp 5 cp"; zero parts dropped, "0 gp" for nothing. */
export function formatCp(cp) {
  cp = Math.max(0, Math.round(Number(cp) || 0));
  const gp = Math.floor(cp / 100);
  const sp = Math.floor((cp % 100) / 10);
  const c = cp % 10;
  const parts = [];
  if (gp) parts.push(`${gp.toLocaleString()} gp`);
  if (sp) parts.push(`${sp} sp`);
  if (c) parts.push(`${c} cp`);
  return parts.length ? parts.join(' ') : '0 gp';
}

/**
 * The chat box's message as plain text. Foundry v14's chat input hands the chatMessage hook
 * HTML ("<p>/nethys ...</p>", "&amp;" for "&", <br> for new lines), and earlier versions plain
 * text; this reads either the way Foundry's own command parser does.
 */
export function chatText(message) {
  const raw = String(message ?? '');
  if (!/[<&]/.test(raw)) return raw.trim();
  const template = document.createElement('template');
  template.innerHTML = raw;
  template.content.querySelectorAll('br').forEach((br) => br.replaceWith('\n'));
  template.content.querySelectorAll('p').forEach((p) => p.append('\n'));
  return template.content.textContent.trim();
}

/**
 * Our sheet-header buttons show only an icon (the sheet header is crowded with other modules'
 * buttons), so the name goes in a hover tooltip. Foundry's old-style window headers have no
 * tooltip of their own for a button, so this adds one after the sheet draws.
 */
const HEADER_TIPS = {
  'dnd-amigos-sync': 'DNDAMIGOS.ActorSheet.HeaderButton',
  'dnd-amigos-check': 'DNDAMIGOS.Check.HeaderButton',
};

export function tipHeaderButtons(app) {
  const root = app?.element?.[0] ?? app?.element;
  if (!root?.querySelectorAll) return;
  for (const [cls, key] of Object.entries(HEADER_TIPS)) {
    root.querySelectorAll(`.window-header .${cls}`).forEach((el) => {
      const text = game.i18n.localize(key);
      el.title = text;
      el.dataset.tooltip = text;
      el.setAttribute('aria-label', text);
    });
  }
}

/**
 * Puts one of our sheet-header buttons in the list: our buttons sit together, in the order of
 * HEADER_TIPS, just left of Close, whatever order the modules' header hooks happen to run in.
 */
export function addHeaderButton(buttons, button) {
  const order = Object.keys(HEADER_TIPS);
  const rank = (b) => order.findIndex((cls) => String(b.class ?? '').split(/\s+/).includes(cls));
  const mine = rank(button);
  let at = buttons.findIndex((b) => String(b.class ?? '').split(/\s+/).includes('close') || (rank(b) > mine && rank(b) !== -1));
  if (at < 0) at = buttons.length;
  buttons.splice(at, 0, button);
}
