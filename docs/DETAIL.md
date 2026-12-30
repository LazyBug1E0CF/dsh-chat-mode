# Chat mode

DSH normally requires you to pick or create a workspace before a new session
can be used. **Chat mode** gives you two ways to work, chosen with a switch on
the new-session screen:

- **工作 (Work)** — the normal flow: pick a workspace, then use its blank
  session.
- **聊天 (Chat)** — a chat session with no project of its own: the workspace
  and preset row is hidden, and the full composer is ready immediately.

The sidebar is split into two peer sections, **工作区 (Workspaces)** and
**聊天 (Chat)**, so chat sessions always live in their own area instead of
being tucked under "Ungrouped".

## Usage

1. Click **新会话** (New session).
2. Under the headline, use the **工作 | 聊天** switch: choosing 聊天 starts a
   chat session directly; the workspace/preset row disappears and the normal
   composer stays available (attach, permissions, model selection, dictation,
   send).
3. Each chat session has its own folder:
   `~/.dsh-chat-mode/sessions/<sessionId>/`. It is the session's working
   directory, so files produced in the conversation land there.
4. In the sidebar's **聊天** section, hover a session and click the merge icon
   (**合并到工作区…**) to move it into a workspace: pick the target workspace
   in the dialog and the session leaves 聊天 and becomes a member of that
   workspace. Its chat files are moved into the workspace directory together
   with it. Hover the moved session under its workspace and click
   **移回聊天** to undo (the files stay in the workspace).

In the sidebar:

- **工作区** — one row per workspace; fold/unfold it, use **+** on a row to
  start a session in that workspace, **⋯** or right-click for its menu.
- **聊天** — every chat session; the **+** in the section header starts a new
  one.

## How it works

The new-session area exposes a slot above the composer, where this plugin adds
the mode switch. DSH's native composer refuses to enable without a workspace,
so **Chat mode is backed by a private workspace named 「聊天」** (directory
`~/.dsh-chat-mode`) that the sidebar never lists: its sessions appear only in
the sidebar's 「聊天」 section, and the workspace row is hidden while Chat mode
is active. This is what keeps the full native composer working in Chat mode.

**Per-session chat folders** — every chat Session works in its own directory
`~/.dsh-chat-mode/sessions/<sessionId>/` (the Host half creates it and points
the session's `workingDirectory` there with a `workspace-root/change` event).
The directory map is kept in `~/.dsh-chat-mode/session-dirs.json`; new chat
sessions get their folder as soon as they join the chat workspace. Files the
conversation creates therefore land in that session's own folder.

**Merge into workspace** — the plugin's Host half performs the move against the
authoritative workspace registry, version-aware: on DSH 0.4+ a Session belongs
to the workspace that accounts its id, so the move uses the public
`detachSession` / `attachSession` account operations (chat workspace → target
workspace); on older 0.3 builds membership was derived from the cwd index, so
that index is overridden instead. In both cases the contents of the session's
chat folder are **moved into the target workspace directory** (name collisions
get a numeric suffix), the mapping is persisted in
`~/.dsh-chat-mode/merges.json`, and the session's working directory is pointed
at the workspace path. The sidebar then shows the session under the target
workspace; **移回聊天** reverses the membership and gives the session a fresh
chat folder (files stay in the workspace).

The sidebar browsing region is a single slot filled by the shipped workspace
browser. A plugin entry registered at a lower priority shadows it, and this
plugin renders the two-section view from public slot data (workspaces, sessions,
statuses) plus the `uiWorkspace` / `contextMenus` services.

## Limitations (practical build)

- The private 「聊天」 workspace can appear in other workspace pickers or
  settings surfaces outside this plugin; it is only hidden from this sidebar.
- The merge relies on DSH's Workspace registry surface: the public account API
  on 0.4+, and the private cwd index override on 0.3. A DSH upgrade that
  changes those internals may require updating the plugin (0.4.0-rc.2 is
  supported).
- No drag-to-reorder and no nested/multi-level workspaces.
- No workspace create / rename / delete dialogs and no session search box in
  the sidebar.
- Session actions (rename, pin, fork, copy id, archive) remain available from
  each row's **⋯** / right-click menu.
