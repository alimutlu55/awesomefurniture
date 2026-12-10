# Automatic design-session persistence

The editor UI stays unchanged. A visitor lands on the page, an anonymous Supabase
identity is restored or created, and a design session is stored automatically.
Edits autosave. Returning to the same browser restores its active session. The
existing three-dot menu's Share design action saves and copies `?session=<id>`.
Signing in is optional and offered in the same menu; if the guest has real work, the person
is asked whether to add it to the account (see [accounts.md](accounts.md)). There are no publish or follow controls.

## Data structure

| Entity | Responsibility |
| --- | --- |
| `auth.users` | Guests (anonymous, no email) and accounts (email and password, or Google) |
| `businesses` | Each business's id and status (`active`, `suspended`); the public app is `furnidraw`. Clients never read it |
| `design_sessions` | Stable session ID, owner, business (`business_id`, fixed at insert), visibility, revision, complete design |
| `session_revisions` | Immutable snapshots, readable only by the owner. Each design keeps its latest 20 and, before those, the last of each day it was edited (`20261205120000_prune_session_revisions.sql`) |
| `session_follows`, `creator_follows` | Reserved relationships for future features; no current UI |

A single owner can own multiple sessions already. The current UI automatically
resumes one active session per browser. Future multiple-session navigation can use
the existing repository contract without restructuring stored designs.

The document is versioned JSONB. It preserves stable fitting IDs, rooms, cabinets,
finishes, geometry, layout intent and planner preferences. New fitting types come
from the existing domain registries and need no new SQL table or column. A change
to the document format requires an explicit codec migration and schemaVersion
increase; unsupported clients reject the document instead of overwriting fields.
The database validates its envelope and enforces a 2 MiB limit. Application codecs
validate the detailed design before loading and saving. Render resources, camera,
selection and other transient editor state are not stored.

## Ownership and sharing

New sessions are private. RLS authorizes writes using `auth.uid() = owner_id` for
anonymous identities just as for future permanent accounts. No service-role key
is sent to the browser. Column grants prevent direct ownership/revision changes.
History is private and appended by an internal, owner-checking trigger.

Only clicking the existing Share action marks a session readable to recipients;
opening the menu alone does not publish it. The link contains the design-session
ID and no write credential. The owner reopens the same session. Another visitor
sees the saved design and receives an independently owned session for editing.
Reopening the shared link reads its latest saved version. Future revocation can
use the existing visibility field. Shared records are public reads, not secret
capability links; expiring/unlisted links would need hashed tokens and a narrow
RPC rather than weaker ownership rules.

Every design belongs to the business it was made under (`business_id`, default
`furnidraw`; see [business-studios.md](business-studios.md#saved-designs-and-their-catalog)).
The trigger that versions a design refuses an unknown or suspended business on
insert, any change of business (also inside `account_merge`), and any change to a
suspended business's design. Reading `design_sessions` is owner-only. Someone
else's shared design is read only through `open_shared_session(id, business)`
(`loadPublicSession`), which returns the design only when it is public, not
deleted and of that business; otherwise nothing, as for an unknown id. The app
asks as its installed business. Following a design or a creator checks for a
public design through `security definer` helpers and is not limited to one
business yet.

## Recovery and concurrency

The Supabase client persists and refreshes the anonymous identity. Browser drafts
are scoped by identity and design-session ID. Initial landing immediately saves
the complete editor scene; subsequent saves are ordered and use atomic expected-
revision predicates. A request cannot silently overwrite a newer revision.
Concurrent edits keep the remote design and automatically persist the local
version in a new session. Network failures preserve the recovery draft and retry.
No new UI is needed for these background operations.

Anonymous ownership survives normal reloads. Clearing browser storage loses its
private write identity; a shared link still grants read access, never ownership.
When the person agrees, everything the guest owns moves into the account with
`account_merge`, the one place a design's owner may change; an account's designs
survive a cleared browser and open on every device. Accounts need SMTP for their
email codes ([accounts.md](accounts.md)).

## Future extensions

Add memberships for collaborative editing, private Storage assets for photos,
an activity/outbox for notifications, and explicit document migrations as those
features arrive. Keep relational metadata for authorization and filtered queries;
do not normalize every fitting type into a separate table. Simultaneous editing
can later use patch operations or CRDTs; current optimistic snapshots protect
multiple independent sessions without that complexity.

Define history retention, quotas, anonymous-user retention, and backup/export
policy before growing usage. Full snapshots currently retain every successful
revision. Keep development and production projects separate before real usage.
