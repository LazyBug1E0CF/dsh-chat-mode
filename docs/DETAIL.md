# Chat mode

DSH normally requires you to pick or create a workspace before a new session
can be used. **Chat mode** gives you two ways to work, chosen with a switch on
the new-session screen:

- **工作 (Work)** — the normal flow: pick a workspace, then use its blank
  session.
- **聊天 (Chat)** — starts a session with **no workspace**. The workspace and
  preset row is hidden, and a simple first-message box appears; sending it
  creates the workspace-less chat session and continues in the normal
  conversation view.

The sidebar is split into two peer sections, **工作区 (Workspaces)** and
**聊天 (Chat)**, so sessions without a workspace always live in their own
area instead of being tucked under "Ungrouped".

## Usage

1. Click **新会话** (New session).
2. Under the headline, use the **工作 | 聊天** switch.
3. In **聊天**, type your first message and press **发送** (Send). The chat
   session is created without a workspace and appears in the sidebar's
   **聊天** section. After the first message the normal composer takes over.

In the sidebar:

- **工作区** — one row per workspace; fold/unfold it, use **+** on a row to
  start a session in that workspace, **⋯** or right-click for its menu.
- **聊天** — every workspace-less session; the **+** in the section header
  starts a new one.

## How it works

The new-session area exposes a slot above the composer, where this plugin adds
the mode switch. DSH's native composer refuses to enable without a workspace,
so **Chat mode is backed by a private workspace named 「聊天」** (directory
`~/.dsh-chat-mode`) that the sidebar never lists: its sessions appear only in
the sidebar's 「聊天」 section, and the workspace row is hidden while Chat mode
is active. This is what keeps the full native composer (attach, permissions,
model selection, dictation, send) working in Chat mode.

The sidebar browsing region is a single slot filled by the shipped workspace
browser. A plugin entry registered at a lower priority shadows it, and this
plugin renders the two-section view from public slot data (workspaces, sessions,
statuses) plus the `uiWorkspace` / `contextMenus` services.

## Limitations (practical build)

- The private 「聊天」 workspace can appear in other workspace pickers or
  settings surfaces outside this plugin; it is only hidden from this sidebar.
- No drag-to-reorder and no nested/multi-level workspaces.
- No workspace create / rename / delete dialogs and no session search box in
  the sidebar.
- Session actions (rename, pin, fork, copy id, archive) remain available from
  each row's **⋯** / right-click menu.
