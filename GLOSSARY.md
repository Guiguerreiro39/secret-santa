# Secret Santa

A family gift-exchange application where an organizer creates a passphrase-protected gift list, manages participants, runs random draws, emails private reveal links, and tracks who has unwrapped their match.

## Language

**Organizer**:
The person who creates a **Secret Santa List** and unlocks its management page using the list's unique URL and **List Passphrase**.
_Avoid_: Host, admin, owner, account holder

**Secret Santa List**:
A named gift-giving group identified by a unique unguessable ID and protected by a **List Passphrase**, progressing from **Draft** to **Drawn** once matches are assigned.
_Avoid_: Group, event, party, room

**List Passphrase**:
The secret phrase chosen when creating a **Secret Santa List** that grants exclusive access to view and manage that list.
_Avoid_: Password, PIN, secret key, login

**Participant**:
A person on a **Secret Santa List** who both gives one gift and receives one gift, identified by name, email address, and an optional gift hint.
_Avoid_: Member, guest, player, user

**Draft**:
The initial state of a **Secret Santa List** in which **Participant**s can be freely added, edited, or removed before any **Assignment**s exist.
_Avoid_: Pending, open, unpublished

**Drawn**:
The active state of a **Secret Santa List** in which every **Participant** holds an **Assignment** forming one unbroken gift-giving cycle.
_Avoid_: Locked, finalized, sent, active

**Assignment**:
The pairing instructing one **Participant** (the giver) to give a gift to another **Participant** (the recipient) within a **Secret Santa List**.
_Avoid_: Match, pairing, draw result

**Cycle Splice**:
Adding a **Participant** to a **Drawn** **Secret Santa List** by redirecting one existing **Assignment** (`G -> R` becomes `G -> New` and `New -> R`) so only one existing giver is affected.
_Avoid_: Hot-add, patch, partial redraw

**Cycle Collapse**:
Removing a **Participant** from a **Drawn** **Secret Santa List** of four or more people by bridging their giver directly to their recipient (`G -> Removed -> R` becomes `G -> R`).
_Avoid_: Auto-heal, unlink

**Redraw**:
Replacing every **Assignment** on a **Drawn** **Secret Santa List** with a new random cycle, invalidating all prior **Reveal Link**s, and re-notifying all **Participant**s.
_Avoid_: Reshuffle, reset

**Reset to Draft**:
Clearing every **Assignment** and revoking every **Reveal Link** on a **Drawn** **Secret Santa List** to return it to **Draft**.
_Avoid_: Unpublish, cancel

**Reveal Link**:
A personal, unauthenticated URL emailed to a **Participant** that opens the interactive screen to unwrap their current **Assignment**.
_Avoid_: Magic link, invite token, share URL

**Reveal**:
The explicit action a **Participant** takes on their **Reveal Link** to unwrap their gift animation and view their assigned recipient and optional gift hint.
_Avoid_: Open, view, claim

**Spoiler Shield**:
The default masked view of **Assignment**s on the management screen that prevents a participating **Organizer** from accidentally seeing who drew them.
_Avoid_: Blur mode, privacy toggle

**Invite Delivery**:
A tracked attempt to email a **Participant** their **Reveal Link**, classified as either an initial draw invite or an updated-assignment notice.
_Avoid_: Mail job, notification log
