// D&D Amigos Connector — scripts/party-journal.js
//
// "Party Journal": one shared journal for what happens at the table but never gets typed into
// the chat (the spoken scenes, decisions, who is where, secrets). The D&D Amigos menu entry adds a
// fresh page named by today's date, already laid out with the same headings every session, with
// the date, GM, players present and current scene filled in, and opens it ready to type into.
//
// The journal is the world's JournalEntry named "Party Journal". If there isn't one yet, the GM's
// click creates it (everyone Owner, so any player can add to it); a player is told to ask the GM.
// One page per date: if today's page already exists it is opened instead of making a second one.

import { esc, t } from './util.js';

const JOURNAL_NAME = 'Party Journal';

/** "Dec 3 2026": the page name, the same style the first page in the journal used. */
export function pageName(date = new Date()) {
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).replace(',', '');
}

/** The page's HTML. `present` is a list of names, `gm` a name, `location` the scene name (any may be empty). */
export function buildTemplate({ date = '', gm = '', present = [], location = '' } = {}) {
  const list = (items) => `<ul>${items.map((i) => `<li>${i}</li>`).join('')}</ul>`;
  const blank = list(['']);
  return [
    `<p><strong>Date:</strong> ${esc(date)} &nbsp;|&nbsp; <strong>GM:</strong> ${esc(gm)}</p>`,
    `<p><strong>Present:</strong> ${esc(present.join(', '))}</p>`,
    '<p><strong>In-game date / time:</strong> &nbsp;|&nbsp; <strong>Weather:</strong> </p>',
    '<h2>Where we are</h2>',
    `<p><strong>Location:</strong> ${esc(location)}</p>`,
    '<p><strong>Environment:</strong> (underwater, dark, hazards)</p>',
    '<p><strong>Party positions:</strong> </p>',
    '<p><strong>Active effects:</strong> (elixirs, spells with long durations)</p>',
    '<h2>What happened</h2>', blank,
    '<h2>People and creatures</h2>',
    list(['<strong>Name</strong>: who they are, what they want, how they treated us']),
    '<h2>Decisions and promises</h2>', blank,
    '<h2>Clues and open questions</h2>', blank,
    '<h2>Loot, rewards and costs</h2>', blank,
    '<h2>Next time</h2>', blank,
    '<h2>Quotes and moments</h2>', blank,
    '<hr>',
    '<p><em>Rolls and typed messages are in the chat log, so this log is for the spoken scenes, decisions, positions and secrets that never get typed.</em></p>',
  ].join('\n');
}

const findJournal = () => game.journal.find((j) => j.name.trim().toLowerCase() === JOURNAL_NAME.toLowerCase()) ?? null;

/** The names to list as present: each connected player's character (their own name if they have none). */
function presentNames() {
  return game.users.filter((u) => u.active && !u.isGM).map((u) => u.character?.name || u.name);
}

function gmName() {
  return (game.users.find((u) => u.active && u.isGM) ?? game.users.find((u) => u.isGM))?.name ?? '';
}

/** Open the whole journal at a page (the big window with the page list, like the lore pages do). */
async function openAtPage(journal, page) {
  const sheet = journal.sheet;
  const size = { width: 820, height: 720 };
  try {
    if ((game.release?.generation ?? 12) >= 13) await sheet.render({ force: true, pageId: page.id, position: size });
    else await sheet.render(true, { pageId: page.id, ...size });
    if (typeof sheet.goToPage === 'function') sheet.goToPage(page.id);
  } catch (err) {
    console.warn('dnd-amigos-connector | could not open the Party Journal at the new page', err);
    try { sheet?.render(true); } catch (e) { /* the page exists either way */ }
  }
}

/** The menu entry: today's page in the Party Journal, made if needed, and opened. */
export async function openPartyJournal() {
  let journal = findJournal();
  if (!journal) {
    if (!game.user.isGM) {
      ui.notifications.warn(t('DNDAMIGOS.PartyJournal.NoJournal'));
      return;
    }
    journal = await JournalEntry.create({ name: JOURNAL_NAME, ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER } });
    ui.notifications.info(t('DNDAMIGOS.PartyJournal.Created'));
  }
  if (!journal.testUserPermission(game.user, 'OWNER')) {
    ui.notifications.warn(t('DNDAMIGOS.PartyJournal.NoEdit'));
    journal.sheet.render(true);
    return;
  }

  const name = pageName();
  const existing = journal.pages.find((p) => p.name === name);
  if (existing) {
    ui.notifications.info(t('DNDAMIGOS.PartyJournal.Exists', { name }));
    await openAtPage(journal, existing);
    return;
  }

  const last = journal.pages.contents.reduce((max, p) => Math.max(max, p.sort ?? 0), 0);
  const [page] = await journal.createEmbeddedDocuments('JournalEntryPage', [{
    name,
    type: 'text',
    sort: last + 100000,
    text: {
      format: CONST.JOURNAL_ENTRY_PAGE_FORMATS?.HTML ?? 1,
      content: buildTemplate({ date: name, gm: gmName(), present: presentNames(), location: game.scenes?.viewed?.name ?? '' }),
    },
  }]);
  ui.notifications.info(t('DNDAMIGOS.PartyJournal.PageCreated', { name }));
  await openAtPage(journal, page);
}
