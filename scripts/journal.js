// D&D Amigos Connector — scripts/journal.js
//
// The Journal window: every journal feature of the module in one place, from the single
// "Journal" entry in the D&D Amigos menu (1.16.0), laid out in the order of a session night
// (1.17.0) so a tired player or GM can tell what to press:
//
//   During the session  open tonight's page (made if needed), or the whole journal. Everyone.
//   After the session   GM: Finish tonight's session, one guided flow with a step bar:
//                       1 check the Party Journal page, 2 Nethys writes the recap from it and
//                       the chat, 3 Post (Session Log, with the page), 4 End of Session Sync.
//   Anytime             NPCs & Places: search, read and add notes; Pull from site (GM).
//
// Sending things up to the site stays in one place: End of Session Sync (it pushes NPCs &
// Places along with the stash and characters).
//
// All the module's journals live in one "D&D Amigos" journal folder: new ones are made there,
// and tidyJournalFolder() moves existing ones in (GM, on load).

import { openDialog } from './windows.js';
import { esc, t, journalFolder } from './util.js';
import { openPartyJournal, findPartyJournal, tonightPage, pageName, pageApproval, pageRecapPosted } from './party-journal.js';
import { openRecapWindow } from './recap.js';
import { openLoreDialog, pullLoreFromSite } from './lore.js';

/** The world journals this module makes. */
const MODULE_JOURNALS = ['Party Journal', 'Session Recaps', 'D&D Amigos: NPCs', 'D&D Amigos: Places'];

/** GM, on load: puts the module's journals that aren't in any folder into the "D&D Amigos" folder. */
export async function tidyJournalFolder() {
  if (!game.user.isGM) return;
  const loose = game.journal.filter((j) => !j.folder && MODULE_JOURNALS.some((n) => n.toLowerCase() === j.name.trim().toLowerCase()));
  if (!loose.length) return;
  const folder = await journalFolder();
  if (!folder) return;
  try {
    await JournalEntry.updateDocuments(loose.map((j) => ({ _id: j.id, folder: folder.id })));
  } catch (err) {
    console.warn('dnd-amigos-connector | could not move the module journals into their folder', err);
  }
}

/** Where tonight stands: 'none' (no page yet), 'started', 'checked' (GM approved), 'done' (recap posted). */
function tonightState(page) {
  if (!page) return 'none';
  if (pageRecapPosted(page)) return 'done';
  if (pageApproval(page)) return 'checked';
  return 'started';
}

/**
 * The Journal window, laid out in the order of a session night so it explains itself:
 *   ① During the session (everyone): tonight's page.
 *   ② After the session (GM): Finish tonight's session (check the page, recap, post, sync).
 *   Anytime: NPCs & Places.
 * A status line says where tonight stands, and only the next thing to do is gold. Every
 * button has its plain-words hint right under it, always shown (no tips to dismiss).
 */
export function openJournalWindow() {
  const isGM = game.user.isGM;
  const state = tonightState(tonightPage());
  const today = pageName();

  // The one gold button: the next thing to do tonight.
  const next = state === 'done' ? null
    : state === 'none' ? 'tonight'
      : isGM ? 'finish' : 'tonight';

  const button = (action, icon, key, hintKey) => `
    <button type="button" class="dnd-amigos-menu-item${next === action ? ' dnd-amigos-menu-item-gold' : ''}" data-action="${action}"><i class="fa-solid ${icon}"></i>${esc(t(key))}</button>
    ${hintKey ? `<p class="dnd-amigos-journal-hint">${esc(t(hintKey))}</p>` : ''}`;
  const section = (titleKey, body, { disabled = false } = {}) => `
    <section class="dnd-amigos-journal-section${disabled ? ' is-disabled' : ''}">
      <h3>${esc(t(titleKey))}</h3>
      ${body}
    </section>`;

  const actions = {
    'tonight': openPartyJournal,
    'open-journal': () => {
      const journal = findPartyJournal();
      if (journal) journal.sheet.render(true);
      else ui.notifications.warn(t('DNDAMIGOS.PartyJournal.NoJournal'));
    },
    'finish': openRecapWindow,
    'lore': openLoreDialog,
    'pull-lore': pullLoreFromSite,
  };

  const dialog = openDialog({
    title: t('DNDAMIGOS.Journal.Title'),
    width: 400,
    content: `
      <div class="dnd-amigos-journal">
        <p class="dnd-amigos-journal-status is-${state}">${esc(t(`DNDAMIGOS.Journal.Status.${state}${isGM ? '' : 'Player'}`, { date: today }))}</p>
        ${section('DNDAMIGOS.Journal.During',
          button('tonight', 'fa-book-open', 'DNDAMIGOS.Journal.Tonight', 'DNDAMIGOS.Journal.TonightHint')
          + `<p class="dnd-amigos-journal-hint"><a data-action="open-journal">${esc(t('DNDAMIGOS.Journal.OpenJournal'))}</a></p>`)}
        ${section('DNDAMIGOS.Journal.After', isGM
          ? button('finish', 'fa-flag-checkered', 'DNDAMIGOS.Journal.Finish', 'DNDAMIGOS.Journal.FinishHint')
          : `<p class="dnd-amigos-journal-hint">${esc(t('DNDAMIGOS.Journal.AfterPlayer'))}</p>`, { disabled: !isGM })}
        ${section('DNDAMIGOS.Journal.Anytime',
          button('lore', 'fa-users', 'DNDAMIGOS.Journal.SearchLore', 'DNDAMIGOS.Journal.SearchLoreHint')
          + (isGM ? button('pull-lore', 'fa-download', 'DNDAMIGOS.Journal.PullLore', 'DNDAMIGOS.Journal.PullLoreHint') : ''))}
      </div>`,
    buttons: { close: { label: game.i18n.localize('Close') } },
    render: (html) => {
      for (const [action, run] of Object.entries(actions)) {
        html.find(`[data-action="${action}"]`).on('click', () => {
          dialog.close();
          run();
        });
      }
    },
  });
}
