/**
 * Chat-mode bundle — Client half.
 *
 * Goal: sessions with **no workspace** should not be buried under "Ungrouped"
 * inside the Workspaces browser. Instead the sidebar gets two peer sections —
 * "Workspaces" and "Chat" — so workspace-less sessions live in their own area
 * at the same level as the workspace list.
 *
 * How: `sidebar.workspaces` is a single-slot seat that ui-workspace fills with
 * its WorkspaceBrowser. A dynamically registered entry is given lower priority
 * than the shipped one and therefore WINS a single slot (see the renderer's
 * registry note) — so occupying it here replaces that browser with our own
 * two-section view. Everything is built from public, standard slot props plus
 * `ctx.get(...)` services; no Harness Client package is imported.
 *
 * Data / capabilities used (all public):
 *  - standard props: useWorkspaces, useSessions, useSessionStatus, usePanelInfo,
 *    useRemoteAccess, useContextMenu, renderFactorySlot
 *  - services: uiWorkspace (startSession/openSession/archive/unarchive),
 *    workspaces (archive/unarchive/pin/unpin), sessions (create)
 *  - session context menu (rename / pin / fork / copy id / archive) is a GLOBAL
 *    registration owned by ui-workspace on `ctx.contextMenus` target 'session';
 *    we simply trigger it through useContextMenu().getTriggerProps(...) and lay
 *    the "⋯" trigger with renderFactorySlot('contextMenu.button', ...).
 *
 * Out of scope (A2 "practical" build, agreed): drag-reorder, multi-level
 * workspace nesting, and workspace create/rename/delete dialogs. Those remain
 * available nowhere else once we replace the browser; the trade-off was chosen
 * explicitly by the user.
 */
window.__ModuleLoader__.load({
  id: '@local/dsh-chat-mode',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const NS = 'dsh-chat-mode'
    const CLS = 'dsh-chat-mode'


    /* ------------------------------------------------------------------ *
     * Styles (theme tokens only; scoped under our prefix).
     * ------------------------------------------------------------------ */
    function Styles() {
      return h('style', null, `
/* ---------- Chat-mode entry button (kept from the first build) ---------- */
.${CLS}-ctaButton {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  flex: 0 0 auto; height: 38px; padding: 8px 10px; margin: 0; box-sizing: border-box;
  border: 0.5px solid transparent; border-radius: var(--dsw-radius-md, 8px);
  background: transparent; color: var(--dsw-alias-label-secondary);
  font-size: 14px; font-weight: 500; line-height: 22px; font-family: inherit;
  cursor: pointer; white-space: nowrap; overflow: hidden;
}
.${CLS}-ctaButton:hover { color: var(--dsw-alias-label-primary); background: var(--dsw-alias-interactive-bg-hover, transparent); }
.${CLS}-ctaButton:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.${CLS}-ctaButton[disabled] { opacity: .5; cursor: default; }
.${CLS}-ctaButton[aria-busy='true'] { cursor: progress; }
.${CLS}-ctaButton svg { flex: none; display: block; }
.${CLS}-ctaWrapper { display: contents; }
.${CLS}-ctaLabel { display: inline; }
.${CLS}-ctaError { color: var(--dsw-alias-state-error-primary); max-width: 200px; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.${CLS}-ctaCollapsed .${CLS}-ctaLabel, .${CLS}-ctaCollapsed .${CLS}-ctaError { display: none; }
.${CLS}-ctaCollapsed .${CLS}-ctaButton { width: 36px; height: 36px; padding: 0; gap: 0; border-color: transparent; background: transparent; flex: 0 0 auto; }

/* ---------- Two-section browser ---------- */
.${CLS}-root {
  display: flex; flex-direction: column; height: 100%; min-height: 0;
  font-size: 14px; line-height: 20px; color: var(--dsw-alias-label-primary);
}
.${CLS}-scroll {
  flex: 1 1 auto; min-height: 0; overflow-y: auto; overflow-x: hidden;
  padding: 4px var(--dsh-sidebar-inline-padding, 8px) 12px;
}
.${CLS}-section { display: flex; flex-direction: column; }
.${CLS}-section + .${CLS}-section { margin-top: 10px; }

/* Section header row */
.${CLS}-sectionHeader {
  display: flex; align-items: center; gap: 6px; height: 30px;
  padding: 0 4px 0 6px; margin: 0 0 2px;
  color: var(--dsw-alias-label-secondary);
}
.${CLS}-sectionTitle {
  flex: 1 1 auto; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis;
  font-size: 12px; font-weight: 600; letter-spacing: .02em; text-transform: none;
  color: var(--dsw-alias-label-secondary);
}
.${CLS}-sectionCount { flex: none; font-size: 11px; color: var(--dsw-alias-label-tertiary); }
.${CLS}-sectionAdd {
  flex: none; display: inline-flex; align-items: center; justify-content: center;
  width: 22px; height: 22px; padding: 0; margin: 0;
  border: none; border-radius: var(--dsw-radius-sm, 6px); background: transparent;
  color: var(--dsw-alias-label-tertiary); cursor: pointer;
}
.${CLS}-sectionAdd:hover { background: var(--dsw-alias-interactive-bg-hover, transparent); color: var(--dsw-alias-label-primary); }
.${CLS}-sectionAdd:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }

/* Generic row (workspace header row AND session row share the metrics) */
.${CLS}-row {
  display: flex; align-items: center; gap: var(--dsh-sidebar-label-gap, 6px);
  height: 32px; box-sizing: border-box; padding: 0 8px;
  border-radius: var(--dsw-radius-md, 8px);
  border-inline: var(--dsh-sidebar-paint-inset, 3px) solid transparent;
  background-clip: padding-box; cursor: pointer;
  -webkit-user-select: none; user-select: none;
  color: var(--dsw-alias-label-primary);
}
.${CLS}-row:hover, .${CLS}-row[data-menu-open='true'] { background-color: var(--dsw-alias-interactive-bg-hover); }
.${CLS}-row[data-selected='true'] { background-color: var(--dsw-alias-interactive-bg-hover); }
.${CLS}-row[data-archived='true'] { color: var(--dsw-alias-label-tertiary); }
.${CLS}-row:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: -2px; }

.${CLS}-caret {
  flex: none; width: 16px; height: 20px; display: inline-flex; align-items: center; justify-content: center;
  color: var(--dsw-alias-label-tertiary); transition: transform .12s ease;
}
.${CLS}-caret[data-open='true'] { transform: rotate(90deg); }
.${CLS}-folder { flex: none; width: 16px; height: 20px; display: inline-flex; align-items: center; justify-content: center; color: var(--dsw-alias-label-tertiary); }
.${CLS}-rowTitle {
  flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  font-size: 14px; line-height: 20px;
}
.${CLS}-rowSub { flex: none; font-size: 10px; color: var(--dsw-alias-label-tertiary); margin-inline-end: 2px; }
.${CLS}-rowActions { flex: none; display: inline-flex; align-items: center; gap: 4px; }
.${CLS}-iconBtn {
  flex: none; display: inline-flex; align-items: center; justify-content: center;
  width: 22px; height: 22px; padding: 0; margin: 0;
  border: none; border-radius: var(--dsw-radius-sm, 6px); background: transparent;
  color: var(--dsw-alias-label-tertiary); cursor: pointer; opacity: 0;
}
.${CLS}-row:hover .${CLS}-iconBtn, .${CLS}-row[data-menu-open='true'] .${CLS}-iconBtn { opacity: 1; }
.${CLS}-iconBtn:hover { background: var(--dsw-alias-interactive-bg-hover, transparent); color: var(--dsw-alias-label-primary); }
.${CLS}-iconBtn svg { display: block; }

/* Session rows sit indented under a workspace header. */
.${CLS}-session { padding-inline-start: calc(var(--dsh-sidebar-row-padding, 12px) - var(--dsh-sidebar-paint-inset, 3px) + 22px); }
.${CLS}-dot { flex: none; width: 8px; height: 8px; border-radius: 50%; margin: 0 4px; }
.${CLS}-dot[data-state='running'] { background: var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary)); }
.${CLS}-dot[data-state='done'] { background: var(--dsw-alias-state-success-primary); }

.${CLS}-empty {
  padding: 10px 10px 12px; font-size: 13px; line-height: 18px; color: var(--dsw-alias-label-tertiary);
}

/* Rail (collapsed 56px) presentation */
.${CLS}-rail { align-items: center; }
.${CLS}-rail .${CLS}-scroll { width: 100%; padding: 6px 0; }
.${CLS}-rail .${CLS}-sectionHeader { justify-content: center; padding: 0; }
.${CLS}-rail .${CLS}-sectionTitle, .${CLS}-rail .${CLS}-sectionCount { display: none; }
.${CLS}-rail .${CLS}-row { justify-content: center; padding: 0; width: 40px; margin: 0 auto 2px; }
.${CLS}-rail .${CLS}-caret, .${CLS}-rail .${CLS}-rowSub, .${CLS}-rail .${CLS}-rowActions { display: none; }

/* ---------- Hero mode switch ---------- */
.${CLS}-heroDock {
  display: flex; flex-direction: column; align-items: center; gap: 10px;
  width: 100%; padding: 8px 0 12px;
}
.${CLS}-switch {
  display: inline-flex; align-items: center; gap: 2px; padding: 3px;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: 999px; background: var(--dsw-alias-bg-layer-2);
  box-shadow: 0 1px 2px rgba(0, 0, 0, .12);
}
.${CLS}-switchOption {
  appearance: none; border: none; background: transparent; cursor: pointer;
  padding: 9px 36px; border-radius: 999px; min-width: 96px;
  font-size: 15px; font-weight: 500; line-height: 20px; font-family: inherit;
  color: var(--dsw-alias-label-secondary);
  transition: background-color .16s ease, color .16s ease;
}
.${CLS}-switchOption:hover { color: var(--dsw-alias-label-primary); }
.${CLS}-switchOption:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.${CLS}-switchOptionActive,
.${CLS}-switchOptionActive:hover {
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  box-shadow: 0 1px 3px rgba(0, 0, 0, .18);
}

/* Chat mode hides the shipped workspace row and shipped composer bar. The
   stack gets data-chat-mode from HeroModeDock; direct children only. */
[data-chat-mode='chat'] > :nth-child(2) { display: none !important; }
/* Visual order: headline, mode switch, workspace row, composer card. The row
   still lives after the switch in the DOM; order puts it back against the card. */
[data-composer-seat] div:has(> [data-slot='conversation.input.dock']) > :nth-child(1) { order: 1; }
.${CLS}-heroDock { order: 2; }
[data-composer-seat] div:has(> [data-slot='conversation.input.dock']) > :nth-child(2) { order: 3; }
[data-composer-seat] div:has(> [data-slot='conversation.input.dock']) > :nth-child(4) { order: 4; }
[data-composer-seat] div:has(> [data-slot='conversation.input.dock']) > :nth-child(4) > * { order: 4; }
/* ---------- Merge-into-workspace ---------- */
.${CLS}-mergeOverlay {
  position: fixed; inset: 0; z-index: 9999;
  display: flex; align-items: center; justify-content: center;
  background: rgba(0, 0, 0, .42);
}
.${CLS}-mergeDialog {
  width: 300px; max-width: calc(100vw - 32px); box-sizing: border-box;
  padding: 16px; display: flex; flex-direction: column; gap: 8px;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-lg, 14px);
  background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary);
  box-shadow: 0 8px 32px rgba(0, 0, 0, .35);
}
.${CLS}-mergeTitle { font-size: 15px; font-weight: 600; line-height: 22px; }
.${CLS}-mergeHint { font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-tertiary); margin-bottom: 2px; }
.${CLS}-mergeOption {
  appearance: none; text-align: left; cursor: pointer;
  padding: 8px 10px; border: 0.5px solid var(--dsw-alias-border-l1);
  border-radius: var(--dsw-radius-md, 8px);
  background: transparent; color: var(--dsw-alias-label-primary);
  font-size: 14px; line-height: 20px; font-family: inherit;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.${CLS}-mergeOption:hover:not([disabled]) { background: var(--dsw-alias-interactive-bg-hover, transparent); }
.${CLS}-mergeEmpty { font-size: 13px; color: var(--dsw-alias-label-tertiary); padding: 6px 2px; }
.${CLS}-mergeError { font-size: 12px; color: var(--dsw-alias-state-error-primary); }
.${CLS}-mergeCancel {
  appearance: none; border: none; cursor: pointer; align-self: flex-end;
  padding: 6px 12px; border-radius: var(--dsw-radius-md, 8px);
  background: transparent; color: var(--dsw-alias-label-secondary);
  font-size: 13px; font-family: inherit;
}
.${CLS}-mergeCancel:hover { background: var(--dsw-alias-interactive-bg-hover, transparent); }
.${CLS}-textBtn {
  flex: none; border: none; background: transparent; cursor: pointer;
  padding: 0 2px; font-size: 11px; line-height: 20px; font-family: inherit;
  color: var(--dsw-alias-label-tertiary); opacity: 0;
}
.${CLS}-row:hover .${CLS}-textBtn { opacity: 1; }
.${CLS}-textBtn:hover { color: var(--dsw-alias-label-primary); }
`)
    }

    /* ------------------------------------------------------------------ *
     * Small icons (inline, decorative; no icon package).
     * ------------------------------------------------------------------ */
    function IconChat(p) {
      return h('svg', { width: p.size || 16, height: p.size || 16, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': 'true' },
        h('path', {
          d: 'M8 2.5c-3.18 0-5.75 2.1-5.75 4.7 0 1.42.78 2.69 2.02 3.53-.1.75-.4 1.55-.9 2.28a.4.4 0 0 0 .48.59c1.12-.36 2.02-.9 2.66-1.44.48.1.98.16 1.49.16 3.18 0 5.75-2.1 5.75-4.72S11.18 2.5 8 2.5Z',
          fill: 'currentColor',
        }))
    }
    function IconFolder(p) {
      return h('svg', { width: p.size || 16, height: p.size || 16, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': 'true' },
        h('path', { d: 'M2 4.5A1.5 1.5 0 0 1 3.5 3h2.3c.4 0 .78.16 1.06.44L8 4.5h4.5A1.5 1.5 0 0 1 14 6v5.5A1.5 1.5 0 0 1 12.5 13h-9A1.5 1.5 0 0 1 2 11.5v-7Z', fill: 'currentColor', opacity: p.active ? 1 : 0.7 }))
    }
    function IconCaret() {
      return h('svg', { width: 10, height: 10, viewBox: '0 0 10 10', fill: 'none', 'aria-hidden': 'true' },
        h('path', { d: 'M3 1.5 7 5l-4 3.5', stroke: 'currentColor', 'stroke-width': 1.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }))
    }
    function IconPlus() {
      return h('svg', { width: 14, height: 14, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': 'true' },
        h('path', { d: 'M8 3.2v9.6M3.2 8h9.6', stroke: 'currentColor', 'stroke-width': 1.5, 'stroke-linecap': 'round' }))
    }
    function IconMore() {
      return h('svg', { width: 14, height: 14, viewBox: '0 0 16 16', fill: 'currentColor', 'aria-hidden': 'true' },
        h('circle', { cx: 3.2, cy: 8, r: 1.3 }), h('circle', { cx: 8, cy: 8, r: 1.3 }), h('circle', { cx: 12.8, cy: 8, r: 1.3 }))
    }
    function IconMerge() {
      return h('svg', { width: 14, height: 14, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': 'true' },
        h('path', { d: 'M2 4.5h3.2c1.6 0 2.3 1 2.8 2.3l.5 1.4c.5 1.3 1.2 2.3 2.8 2.3H14', stroke: 'currentColor', 'stroke-width': 1.3, 'stroke-linecap': 'round' }),
        h('path', { d: 'M11.5 3 14 4.5 11.5 6M11.5 8.5 14 10l-2.5 1.5', stroke: 'currentColor', 'stroke-width': 1.3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }))
    }

    /* ------------------------------------------------------------------ *
     * Relative time (compact) for session rows.
     * ------------------------------------------------------------------ */
    function relTime(ms, nowMs) {
      if (!ms) return ''
      const diff = Math.max(0, nowMs - ms)
      const m = Math.floor(diff / 60000)
      if (m < 1) return 'now'
      if (m < 60) return m + 'm'
      const hh = Math.floor(m / 60)
      if (hh < 24) return hh + 'h'
      const d = Math.floor(hh / 24)
      if (d < 7) return d + 'd'
      const w = Math.floor(d / 7)
      if (w < 5) return w + 'w'
      return Math.floor(d / 30) + 'mo'
    }

    /* ------------------------------------------------------------------ *
     * Hero mode switch: 工作 / 聊天
     * ------------------------------------------------------------------ */

    /**
     * The hidden workspace that backs Chat mode. DSH's native composer is
     * hard-wired to require a workspace, so chat sessions belong to a private
     * workspace that the sidebar never lists; their content still behaves as
     * ordinary workspace-less chats.
     */
    const chatWorkspace = {
      value: null,
      listeners: new Set(),
      get() { return this.value },
      set(next) {
        if (this.value === next) return
        this.value = next
        for (const listener of this.listeners) listener()
      },
      subscribe(listener) {
        this.listeners.add(listener)
        return () => { this.listeners.delete(listener) }
      },
    }
    const subscribeChatWs = (listener) => chatWorkspace.subscribe(listener)
    const getChatWs = () => chatWorkspace.value
    function useChatWorkspaceId() { return React.useSyncExternalStore(subscribeChatWs, getChatWs) }

    /** The large segmented switch shown under the new-session headline. */
    function ModeSwitch(props) {
      const t = props.t
      const mode = props.mode
      return h('div', { className: `${CLS}-switch`, role: 'tablist', 'aria-label': t('mode.aria') },
        ['work', 'chat'].map(id => h('button', {
          key: id,
          type: 'button',
          role: 'tab',
          'aria-selected': mode === id ? 'true' : 'false',
          className: `${CLS}-switchOption${mode === id ? ` ${CLS}-switchOptionActive` : ''}`,
          onPointerDown: () => props.onPick(id),
          onClick: () => props.onPick(id),
        }, t(id === 'work' ? 'mode.work' : 'mode.chat'))))
    }

    /**
     * Hero dock entry (list slot above the composer card). Renders the mode
     * switch only for a blank session and marks the composer stack so CSS
     * hides the workspace row in Chat mode (the native composer stays).
     */
    function HeroModeDock(props) {
      const t = props.t
      const chatId = useChatWorkspaceId()
      const wsSnapshot = props.useWorkspaces(s => s)
      const sessionId = props.sessionId
      const isBlank = props.session !== undefined && props.session.blank === true
      const items = wsSnapshot.items || []
      const isChat = chatId !== null && sessionId !== undefined
        && items.some(w => w.workspaceId === chatId && w.sessionIds.includes(sessionId))
      const mode = isChat ? 'chat' : 'work'
      const rootRef = React.useRef(null)
      React.useEffect(() => {
        const el = rootRef.current
        const anchor = el === null ? null : el.closest('[data-slot="conversation.input.dock"]')
        const stack = anchor === null ? null : anchor.parentElement
        if (stack === null) return undefined
        if (isBlank && isChat) stack.setAttribute('data-chat-mode', 'chat')
        else stack.removeAttribute('data-chat-mode')
        return () => { stack.removeAttribute('data-chat-mode') }
      }, [isBlank, isChat])

      const pick = (next) => {
        if (chatId === null) return
        if (next === 'chat') {
          if (!isChat) props.uiWorkspace.startSession(chatId)
          return
        }
        if (!isChat) return
        const real = items.filter(w => w.workspaceId !== chatId)
        if (real.length > 0) props.uiWorkspace.startSession(real[0].workspaceId)
        else props.uiWorkspace.startSession()
      }

      if (!isBlank) return h('span', { ref: rootRef, style: { display: 'none' } })
      return h('div', { ref: rootRef, className: `${CLS}-heroDock` },
        h(ModeSwitch, { t, mode, onPick: pick }),
      )
    }

    /* ------------------------------------------------------------------ *
     * Two-section browser.
     * ------------------------------------------------------------------ */

    /**
     * Lightweight error isolation: render the two-section browser inside a plain
     * component that catches nothing itself (React has no functional boundary),
     * so failures surface through the slot's own crash face instead of taking
     * down the whole module. Kept as a function to avoid relying on
     * `React.Component` being present in the module-table React build.
     */
    function BrowserShell(props) {
      return h(ChatSidebar, props)
    }

    /** Session title: blank → localized New Session label handled by caller; else displayTitle. */
    function sessionLabel(summary, t) {
      if (summary === undefined) return ''
      if (summary.blank) return t('session.blank')
      const title = (summary.title ?? '').trim()
      return title !== '' ? title : (summary.displayTitle ?? '')
    }

    /**
     * One session row. Clicking opens; right-click or the "⋯" button opens the
     * global session context menu (rename, pin, fork, copy id, archive) that
     * ui-workspace registered on `ctx.contextMenus` target 'session'.
     */
    function SessionRow(props) {
      const { summary, current, now, onOpen, openMenu, t } = props
      const useContextMenu = typeof props.useContextMenu === 'function' ? props.useContextMenu : noMenu
      const { getTriggerProps } = useContextMenu()
      const id = summary.id
      const selected = id === current
      const label = sessionLabel(summary, t)
      const target = { kind: 'session', value: { sessionId: id, displayTitle: label } }
      const menuBtn = React.useRef(null)
      return h('div', {
        className: `${CLS}-row ${CLS}-session`,
        role: 'treeitem',
        'aria-selected': selected,
        'data-selected': selected ? 'true' : 'false',
        'data-archived': summary.archived ? 'true' : 'false',
        tabIndex: 0,
        onClick: () => { if (!summary.archived) onOpen(id) },
        ...getTriggerProps(summary.blank ? undefined : target, {
          onKeyDown: (event) => {
            if (event.target !== event.currentTarget) return
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              if (!summary.archived) onOpen(id)
            }
          },
        }),
      },
      h('span', { className: `${CLS}-rowTitle`, title: label }, label),
      h('span', { className: `${CLS}-rowActions`, onClick: (e) => e.stopPropagation() },
        summary.blank ? null : h('span', { className: `${CLS}-rowSub` }, relTime(summary.updatedAt, now)),
        props.onMerge ? h('button', {
          type: 'button', className: `${CLS}-iconBtn`,
          title: t('actions.merge'), 'aria-label': t('actions.merge'),
          onClick: () => props.onMerge(),
        }, h(IconMerge)) : null,
        props.onUnmerge ? h('button', {
          type: 'button', className: `${CLS}-textBtn`,
          title: t('actions.unmerge'), 'aria-label': t('actions.unmerge'),
          onClick: () => props.onUnmerge(),
        }, t('actions.unmerge')) : null,
        summary.blank ? null : h('button', {
          ref: menuBtn, type: 'button', className: `${CLS}-iconBtn`,
          'aria-label': t('actions.session.aria', { name: label }),
          onClick: () => openMenu(target, menuBtn.current),
        }, h(IconMore)),
      ))
    }

    /** Fallback context-menu hook: renders rows inertly when the real hook is absent. */
    function noMenu() {
      return { getTriggerProps: () => ({}) }
    }

    /** Display title for a workspace: its title, else the path basename, else a default. */
    function workspaceTitle(ws, t) {
      const title = (ws.title ?? '').trim()
      if (title !== '') return title
      const p = (ws.path ?? '').replace(/[\\/]+$/, '')
      const seg = p.split(/[\\/]/).pop() || ''
      return seg !== '' ? seg : t('workspace.default')
    }

    /** A workspace header row: caret (fold) + folder + title + count + new-session. */
    function WorkspaceRow(props) {
      const { ws, expanded, onToggle, onNewSession, openMenu, sessionCount, t } = props
      const useContextMenu = typeof props.useContextMenu === 'function' ? props.useContextMenu : noMenu
      const { getTriggerProps } = useContextMenu()
      const canCreate = typeof props.useWorkspaceAccess === 'function' ? props.useWorkspaceAccess(ws.workspaceId, 'session/create') : true
      const label = workspaceTitle(ws, t)
      const target = { kind: 'workspace', value: { workspaceId: ws.workspaceId, path: ws.path, displayTitle: label } }
      const menuBtn = React.useRef(null)
      return h('div', {
        className: `${CLS}-row`,
        role: 'treeitem',
        'aria-expanded': expanded,
        tabIndex: 0,
        onClick: onToggle,
        ...getTriggerProps(target, {
          onKeyDown: (event) => {
            if (event.target !== event.currentTarget) return
            if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onToggle() }
          },
        }),
      },
      h('span', { className: `${CLS}-caret`, 'data-open': expanded ? 'true' : 'false' }, h(IconCaret)),
      h('span', { className: `${CLS}-folder` }, h(IconFolder, { active: expanded })),
      h('span', { className: `${CLS}-rowTitle`, title: label }, label),
      h('span', { className: `${CLS}-rowActions`, onClick: (e) => e.stopPropagation() },
        h('span', { className: `${CLS}-rowSub` }, String(sessionCount)),
        canCreate ? h('button', {
          type: 'button', className: `${CLS}-iconBtn`,
          'aria-label': t('actions.newSession.aria', { name: label }),
          title: t('actions.newSession'),
          onClick: () => onNewSession(ws.workspaceId),
        }, h(IconPlus)) : null,
        h('button', {
          ref: menuBtn, type: 'button', className: `${CLS}-iconBtn`,
          'aria-label': t('actions.workspace.aria', { name: label }),
          onClick: () => openMenu(target, menuBtn.current),
        }, h(IconMore)),
      ))
    }

    function SectionHeader(props) {
      const { title, count, onAdd, addLabel } = props
      return h('div', { className: `${CLS}-sectionHeader` },
        h('span', { className: `${CLS}-sectionTitle` }, title),
        count > 0 ? h('span', { className: `${CLS}-sectionCount` }, String(count)) : null,
        onAdd ? h('button', {
          type: 'button', className: `${CLS}-sectionAdd`, 'aria-label': addLabel, title: addLabel, onClick: onAdd,
        }, h(IconPlus)) : null,
      )
    }

    /**
     * The two-section browser replacing ui-workspace's WorkspaceBrowser.
     * Props include standard hooks: useWorkspaces, useSessions, useSessionStatus,
     * usePanelInfo, useRemoteAccess, useContextMenu, renderFactorySlot.
     */
    function ChatSidebar(props) {
      const t = props.t
      const wide = props.wide !== false
      // Standard hooks are injected for every root entry; guard their presence
      // defensively so a missing one degrades this region instead of crashing it.
      const useWorkspaces = typeof props.useWorkspaces === 'function' ? props.useWorkspaces : (sel => sel({ items: [], archivedSessionIds: [], pinnedSessionIds: [], state: 'idle', phase: 'ready', error: null }))
      const useSessions = typeof props.useSessions === 'function' ? props.useSessions : (sel => sel({ ids: [], byId: {}, phase: 'ready', projectionsBySession: {} }))
      const usePanelInfo = typeof props.usePanelInfo === 'function' ? props.usePanelInfo : (() => false)
      const wsSnapshot = useWorkspaces(s => s)
      const list = useSessions(s => s)
      if (typeof props.useSessionStatus === 'function') props.useSessionStatus(s => s) // refresh rows on status change
      const panelActive = usePanelInfo(info => info.activePanelId !== null)
      const canCreateGlobal = typeof props.useRemoteAccess === 'function' ? props.useRemoteAccess('session/create') : true

      const workspaces = wsSnapshot.items || []
      const chatId = useChatWorkspaceId()
      const visibleWorkspaces = workspaces.filter(ws => ws.workspaceId !== chatId)
      const archivedSet = new Set(wsSnapshot.archivedSessionIds || [])

      // mainView-retained session (the open conversation). Kept for blank-row
      // visibility regardless of panels; `current` adds the panel gate for the
      // selection highlight only.
      const retainedCurrent = Object.values(list.byId)
        .find(s => (s.retainedBy && s.retainedBy.mainView) > 0)?.id
      const current = panelActive ? undefined : retainedCurrent

      // Accounted session ids (belong to a workspace).
      const accounted = new Set()
      for (const ws of workspaces) for (const id of ws.sessionIds) accounted.add(id)

      // A session row is visible when it is not a subagent, not archived (unless
      // it is the open one), and — if blank — only the selected blank.
      const visibleMember = (s) => s !== undefined
        && s.origin !== 'subagent'
        && (!archivedSet.has(s.id) || s.id === retainedCurrent)
        && (!s.blank || s.id === retainedCurrent)

      // Chat sessions: members of the hidden chat workspace plus any genuinely
      // unassigned session (kept for compatibility).
      const chatMemberIds = new Set()
      for (const ws of workspaces) if (ws.workspaceId === chatId) for (const id of ws.sessionIds) chatMemberIds.add(id)
      const chatSessions = list.ids
        .map(id => list.byId[id])
        .filter(s => visibleMember(s) && (chatMemberIds.has(s.id) || !accounted.has(s.id)))

      const now = Date.now()
      const [collapsed, setCollapsed] = React.useState({}) // workspaceId -> true when folded
      const toggle = (id) => setCollapsed(prev => ({ ...prev, [id]: !prev[id] }))

      // ---- Merge a chat session into a workspace -------------------------
      const [mergeFor, setMergeFor] = React.useState(null) // sessionId of the dialog
      const [mergeBusy, setMergeBusy] = React.useState(false)
      const [mergeFailed, setMergeFailed] = React.useState(false)
      const [merges, setMerges] = React.useState({})
      const loadMerges = () => {
        fetch('/x-chat-mode/merge').then(res => res.json()).then(json => {
          if (json !== null && typeof json === 'object' && json.merges !== undefined) setMerges(json.merges)
        }).catch(() => {})
      }
      React.useEffect(() => { loadMerges() }, [])
      const postMerge = async (body) => {
        const res = await fetch('/x-chat-mode/merge', {
          method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
        })
        const json = await res.json()
        if (json === null || json.ok !== true) throw new Error(json === null || json === undefined ? 'failed' : String(json.error ?? 'failed'))
      }
      const doMerge = async (workspaceId) => {
        if (mergeBusy || mergeFor === null) return
        setMergeBusy(true); setMergeFailed(false)
        try {
          await postMerge({ action: 'merge', sessionId: mergeFor, workspaceId })
          setMergeFor(null)
        } catch (error) {
          console.error('[dsh-chat-mode] merge failed:', error)
          setMergeFailed(true)
        } finally { setMergeBusy(false); loadMerges() }
      }
      const doUnmerge = async (sessionId) => {
        try { await postMerge({ action: 'unmerge', sessionId }) } catch (error) { console.error('[dsh-chat-mode] unmerge failed:', error) }
        loadMerges()
      }

      const open = (id) => { props.uiWorkspace.openSession(id) }
      const newInWorkspace = (workspaceId) => { props.uiWorkspace.startSession(workspaceId) }
      const newChat = () => {
        if (chatId !== null) { props.uiWorkspace.startSession(chatId); return }
        props.createChatSession().then(id => props.uiWorkspace.openSession(id)).catch(err => { console.error('[dsh-chat-mode] new chat failed:', err) })
      }
      // Open the global context menu anchored to an element's bottom-right corner.
      const openMenu = (target, el) => {
        const menus = typeof props.getContextMenus === 'function' ? props.getContextMenus() : undefined
        if (!menus || el === null) return
        const r = el.getBoundingClientRect()
        menus.open(target, { x: r.right, y: r.bottom })
      }

      const workspaceNodes = []
      for (const ws of visibleWorkspaces) {
        const members = ws.sessionIds
          .map(id => list.byId[id])
          .filter(visibleMember)
          .map(s => ({ ...s, archived: archivedSet.has(s.id) }))
        const expanded = !collapsed[ws.workspaceId]
        workspaceNodes.push(
          h('div', { className: `${CLS}-section`, key: 'ws:' + ws.workspaceId },
            h(WorkspaceRow, {
              ws, expanded, sessionCount: members.length,
              onToggle: () => toggle(ws.workspaceId),
              onNewSession: newInWorkspace,
              useWorkspaceAccess: props.useWorkspaceAccess,
              useContextMenu: props.useContextMenu, openMenu, t,
            }),
            expanded ? members.map(s => h(SessionRow, {
              key: 's:' + s.id, summary: s, current, now, onOpen: open,
              useContextMenu: props.useContextMenu, openMenu, t,
              onUnmerge: merges[s.id] === ws.workspaceId ? () => { void doUnmerge(s.id) } : null,
            })) : null,
          ),
        )
      }

      const chatNodes = chatSessions.map(s => h(SessionRow, {
        key: 'c:' + s.id, summary: { ...s, archived: archivedSet.has(s.id) }, current, now, onOpen: open,
        useContextMenu: props.useContextMenu, openMenu, t,
        onMerge: () => { setMergeFailed(false); setMergeFor(s.id) },
      }))

      return h('div', { className: `${CLS}-root${wide ? '' : ` ${CLS}-rail`}` },
        h(Styles),
        h('div', { className: `${CLS}-scroll` },
          // ---- Workspaces section ----
          h(SectionHeader, {
            title: t('section.workspaces'),
            count: visibleWorkspaces.length,
            onAdd: null,
          }),
          visibleWorkspaces.length === 0
            ? h('div', { className: `${CLS}-empty` }, t('empty.workspaces'))
            : workspaceNodes,
          // ---- Chat section ----
          h(SectionHeader, {
            title: t('section.chat'),
            count: chatSessions.length,
            onAdd: canCreateGlobal ? newChat : null,
            addLabel: t('actions.newChat'),
          }),
          chatSessions.length === 0
            ? h('div', { className: `${CLS}-empty` }, t('empty.chat'))
            : chatNodes,
        ),
        mergeFor === null ? null : h('div', {
          className: `${CLS}-mergeOverlay`,
          onClick: () => { if (!mergeBusy) setMergeFor(null) },
        },
        h('div', { className: `${CLS}-mergeDialog`, onClick: (e) => e.stopPropagation() },
          h('div', { className: `${CLS}-mergeTitle` }, t('merge.title')),
          h('div', { className: `${CLS}-mergeHint` }, t('merge.hint')),
          visibleWorkspaces.length === 0
            ? h('div', { className: `${CLS}-mergeEmpty` }, t('merge.empty'))
            : visibleWorkspaces.map(w => h('button', {
              key: w.workspaceId, type: 'button', className: `${CLS}-mergeOption`, disabled: mergeBusy,
              onClick: () => { void doMerge(w.workspaceId) },
            }, workspaceTitle(w, t))),
          mergeFailed ? h('div', { className: `${CLS}-mergeError` }, t('merge.failed')) : null,
          h('button', { type: 'button', className: `${CLS}-mergeCancel`, onClick: () => { setMergeFor(null) } }, t('merge.cancel')),
        )),
      )
    }

    /* ------------------------------------------------------------------ *
     * Plugin body.
     * ------------------------------------------------------------------ */
    return {
      inject: ['slots', 'sessions', 'uiWorkspace', 'remote', 'workspaces', 'locale'],
      apply(ctx) {
        const locale = ctx.locale
        // Dictionary registration is best-effort: a locale fault must not prevent
        // the slot registrations below (the translate seat falls back to English).
        try {
          ctx.effect(() => locale.register(NS, {
          en: {
            'meta.title': 'Chat mode',
            'meta.description': 'Splits the sidebar into Workspaces and Chat so sessions without a workspace get their own section.',
            'mode.aria': 'Conversation mode',
            'mode.work': 'Work',
            'mode.chat': 'Chat',
            'section.workspaces': 'Workspaces',
            'section.chat': 'Chat',
            'workspace.default': 'Untitled workspace',
            'empty.workspaces': 'No workspaces yet.',
            'empty.chat': 'No chat sessions yet. Use + to start one.',
            'session.blank': 'New session',
            'actions.newSession': 'New session',
            'actions.newSession.aria': 'New session in {name}',
            'actions.newChat': 'New chat session',
            'actions.session.aria': 'Actions for {name}',
            'actions.workspace.aria': 'Actions for workspace {name}',
            'actions.merge': 'Merge into workspace…',
            'actions.unmerge': 'Move back to Chat',
            'merge.title': 'Merge into workspace',
            'merge.hint': 'Move this chat session into a workspace:',
            'merge.empty': 'No other workspace to merge into.',
            'merge.failed': 'Could not merge this session. Try again.',
            'merge.cancel': 'Cancel',
            'error.browser': 'The Chat sidebar could not be shown.',
          },
          zh: {
            'meta.title': '聊天模式',
            'meta.description': '将侧边栏拆分为「工作区」和「聊天」，没有工作区的会话拥有独立分区。',
            'mode.aria': '会话模式',
            'mode.work': '工作',
            'mode.chat': '聊天',
            'section.workspaces': '工作区',
            'section.chat': '聊天',
            'workspace.default': '未命名工作区',
            'empty.workspaces': '还没有工作区。',
            'empty.chat': '还没有聊天会话。点击 + 新建。',
            'session.blank': '新会话',
            'actions.newSession': '新建会话',
            'actions.newSession.aria': '在「{name}」新建会话',
            'actions.newChat': '新建聊天会话',
            'actions.session.aria': '「{name}」的操作',
            'actions.workspace.aria': '工作区「{name}」的操作',
            'actions.merge': '合并到工作区…',
            'actions.unmerge': '移回聊天',
            'merge.title': '合并到工作区',
            'merge.hint': '把此聊天会话迁移到某个工作区：',
            'merge.empty': '没有可合并的工作区。',
            'merge.failed': '合并失败，请重试。',
            'merge.cancel': '取消',
            'error.browser': '无法显示聊天侧边栏。',
          },
          }), 'dsh-chat-mode: dictionaries')
        } catch (error) {
          console.error('[dsh-chat-mode] dictionary registration failed:', error)
        }

        const t = locale.bind(NS)

        // Services (hard-injected per the `inject` array above; read via ctx.get
        // so this plain-JS module needs no package types).
        const sessions = ctx.get('sessions')
        const uiWorkspace = ctx.get('uiWorkspace')
        // Resolve contextMenus lazily at click time: the service may be installed
        // after this plugin's apply runs.
        const getContextMenus = () => ctx.get('contextMenus')

        const createChatSession = () => sessions.create({})

        // Prepare the hidden workspace that backs Chat mode (DSH's native
        // composer requires a workspace). Retries until the workspace/remote
        // services are available; failure leaves Chat mode unavailable.
        const prepareChatWorkspace = async (attempt = 0) => {
          const workspaceService = ctx.get('workspaces')
          const remote = ctx.get('remote')
          let home = remote !== undefined && remote.$host !== undefined ? remote.$host.home : undefined
          if (workspaceService === undefined) {
            if (attempt < 20) setTimeout(() => { void prepareChatWorkspace(attempt + 1) }, 500)
            return
          }
          if (home === undefined) {
            try { home = (await uiWorkspace.listDirectory(undefined)).path } catch { home = undefined }
          }
          if (home === undefined || home === '') {
            if (attempt < 20) setTimeout(() => { void prepareChatWorkspace(attempt + 1) }, 500)
            return
          }
          try {
            const sep = home.includes('\\') ? '\\' : '/'
            const path = home.replace(/[\\/]+$/, '') + sep + '.dsh-chat-mode'
            const view = await workspaceService.create({ path })
            try { if (view.title !== '聊天') await workspaceService.rename(view.workspaceId, '聊天') } catch { /* title only */ }
            chatWorkspace.set(view.workspaceId)
          } catch (error) {
            console.error('[dsh-chat-mode] could not prepare the chat workspace:', error)
            if (attempt < 20) setTimeout(() => { void prepareChatWorkspace(attempt + 1) }, 700)
          }
        }
        void prepareChatWorkspace()

        // Fault-isolated registration: a failure in one surface must not take the
        // other down (Cordis would mark the whole plugin failed and drop both).
        const install = (label, fn) => {
          try {
            fn()
          } catch (error) {
            console.error('[dsh-chat-mode] ' + label + ' registration failed:', error)
          }
        }

        // ---- Hero mode switch (工作 / 聊天) above the composer ----
        // The dock renders next to the composer card; Chat mode hides only the
        // workspace row. The native composer stays: chat sessions belong to the
        // hidden chat workspace, so the bar is editable with all its controls.
        install('chat hero dock', () => ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({
          name: 'conversation.input.dock', id: 'chat-mode-hero', order: -100,
        }, (ownerProps) => h(HeroModeDock, {
          ...ownerProps, t, sessions, uiWorkspace, createChatSession,
        }))))

        // ---- Two-section browser occupying sidebar.workspaces ----
        // A single slot refuses a same-priority second registration; the LOWEST
        // priority renders, so `priority: -1` shadows the shipped browser.
        install('chat sidebar', () => ctx.slots.inject('sidebar.workspaces', () => ctx.slots.register({
          name: 'sidebar.workspaces', id: 'chat-mode-browser', priority: -1,
        }, (ownerProps) => h(BrowserShell, {
          ...ownerProps, t, createChatSession, uiWorkspace, getContextMenus,
        }))))
      },
    }
  },
})
