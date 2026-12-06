// D&D Amigos Connector — scripts/journal.js
//
// The Journal window: every journal feature of the module in one place, from the single
// "Journal" entry in the D&D Amigos menu (1.16.0; before that they were five separate menu
// entries). Three sections:
//
//   Party Journal   open tonight's page (made if needed), or the whole journal. Everyone.
//   Session Recap   GM: review and approve the night's Party Journal page, then Nethys writes
//                   the recap from that page and the chat; Post sends it to the Session Log
//                   (with the approved page) and saves it in Session Recaps.
//   NPCs & Places   search, read and add notes (everyone); Pull from site (GM).
//
// Sending things up to the site stays in one place: End of Session Sync (it pushes NPCs &
// Places along with the stash and characters).
//
// All the module's journals live in one "D&D Amigos" journal folder: new ones are made there,
// and tidyJournalFolder() moves existing ones in (GM, on load).

import { openDialog } from './windows.js';
import { esc, t, journalFolder } from './util.js';
import { openPartyJournal, findPartyJournal } from './party-journal.js';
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

export function openJournalWindow() {
  const isGM = game.user.isGM;
  const button = (action, icon, key, gold = false) =>
    `<button type="button" class="dnd-amigos-menu-item${gold ? ' dnd-amigos-menu-item-gold' : ''}" data-action="${action}"><i class="fa-solid ${icon}"></i>${esc(t(key))}</button>`;
  const section = (titleKey, introKey, buttons) => `
    <section class="dnd-amigos-journal-section">
      <h3>${esc(t(titleKey))}</h3>
      <p class="notes">${esc(t(introKey))}</p>
      <div class="dnd-amigos-menu-list">${buttons.join('')}</div>
    </section>`;

  const actions = {
    'tonight': openPartyJournal,
    'open-journal': () => {
      const journal = findPartyJournal();
      if (journal) journal.sheet.render(true);
      else ui.notifications.warn(t('DNDAMIGOS.PartyJournal.NoJournal'));
    },
    'recap': openRecapWindow,
    'lore': openLoreDialog,
    'pull-lore': pullLoreFromSite,
  };

  const dialog = openDialog({
    title: t('DNDAMIGOS.Journal.Title'),
    width: 380,
    content: `
      <div class="dnd-amigos-journal">
        ${section('DNDAMIGOS.Journal.PartyJournal', 'DNDAMIGOS.Journal.PartyJournalIntro', [
          button('tonight', 'fa-book-open', 'DNDAMIGOS.Journal.Tonight', true),
          button('open-journal', 'fa-book', 'DNDAMIGOS.Journal.OpenJournal'),
        ])}
        ${section('DNDAMIGOS.Journal.Recap', isGM ? 'DNDAMIGOS.Journal.RecapIntroGm' : 'DNDAMIGOS.Journal.RecapIntroPlayer',
          isGM ? [button('recap', 'fa-feather', 'DNDAMIGOS.Journal.WriteRecap', true)] : [])}
        ${section('DNDAMIGOS.Journal.Lore', isGM ? 'DNDAMIGOS.Journal.LoreIntroGm' : 'DNDAMIGOS.Journal.LoreIntroPlayer', [
          button('lore', 'fa-users', 'DNDAMIGOS.Journal.SearchLore'),
          ...(isGM ? [button('pull-lore', 'fa-download', 'DNDAMIGOS.Journal.PullLore')] : []),
        ])}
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
