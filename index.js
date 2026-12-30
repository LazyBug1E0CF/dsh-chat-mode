/**
 * Host half of the Chat-mode bundle.
 *
 * Besides loading the Client half and preparing the private directory backing
 * the hidden 「聊天」 workspace, this Host row owns:
 *
 *  1. Per-session chat folders. Every chat Session gets its own directory
 *     `~/.dsh-chat-mode/sessions/<sessionId>/` as its effective working
 *     directory (the `workingDirectory` projection), so files produced in a
 *     chat conversation land there.
 *  2. "Merge into workspace". The move is performed against the authoritative
 *     workspace registry. DSH 0.4 exposes public `detachSession` /
 *     `attachSession` on a Workspace entity (membership = the workspace's
 *     stored `sessionIds` account; a Session belongs to the workspace that
 *     accounts its id, whatever directory it works in). Older 0.3 builds
 *     derived membership from the Session header cwd through a registry
 *     `sessionPaths` index, so the legacy branch keeps overriding that index.
 *     In both cases the session's chat files are moved into the target
 *     workspace directory, its working directory is pointed there, and the
 *     merge map is persisted in `~/.dsh-chat-mode/merges.json`.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmdirSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

/** Private chat workspace directory. */
export const chatDirectory = join(homedir(), '.dsh-chat-mode')

const SESSIONS_DIR = join(chatDirectory, 'sessions')
const MERGES_FILE = join(chatDirectory, 'merges.json')
const DIRS_FILE = join(chatDirectory, 'session-dirs.json')
const LOG_FILE = join(chatDirectory, 'host.log')

export const inject = ['webServer', 'workspaceRegistry']

/** Append one line to the plugin's host log (diagnostics only). */
function log(line) {
  try {
    writeFileSync(LOG_FILE, new Date().toISOString() + ' ' + String(line) + '\n', { flag: 'a' })
  } catch { /* ignore */ }
}

function readJson(file, fallback) {
  try {
    const value = JSON.parse(readFileSync(file, 'utf8'))
    return value !== null && typeof value === 'object' ? value : fallback
  } catch { return fallback }
}
function writeJson(file, value) {
  mkdirSync(chatDirectory, { recursive: true })
  writeFileSync(file, JSON.stringify(value, null, 2))
}

const readMerges = () => readJson(MERGES_FILE, {})
const writeMerges = (m) => writeJson(MERGES_FILE, m)
const readDirs = () => readJson(DIRS_FILE, {})
const writeDirs = (d) => writeJson(DIRS_FILE, d)

function canonical(path) {
  try { return realpathSync(path) } catch { return path }
}

function samePath(a, b) {
  if (a === undefined || b === undefined) return false
  const left = canonical(String(a))
  const right = canonical(String(b))
  return process.platform === 'win32' ? left.toLowerCase() === right.toLowerCase() : left === right
}

function send(res, code, payload) {
  res.writeHead(code, { 'content-type': 'application/json' })
  res.end(JSON.stringify(payload))
}

/** Move every entry of `src` into `dst` (recursive; name collisions get a suffix). Returns moved count. */
function moveEntries(src, dst) {
  let moved = 0
  for (const name of readdirSync(src)) {
    const from = join(src, name)
    let to = join(dst, name)
    if (existsSync(to)) {
      if (statSync(from).isDirectory() && statSync(to).isDirectory()) { moved += moveEntries(from, to); continue }
      let i = 2
      while (existsSync(to)) { to = join(dst, name + ' (' + i + ')'); i++ }
    }
    renameSync(from, to)
    moved++
  }
  return moved
}

/** Move a chat Session's folder contents into the target workspace directory. */
function moveSessionFiles(sessionId, targetDir) {
  const dirs = readDirs()
  const dir = dirs[sessionId] !== undefined && typeof dirs[sessionId] === 'object' ? dirs[sessionId].dir : join(SESSIONS_DIR, String(sessionId))
  if (dir === undefined || !existsSync(dir)) return 0
  mkdirSync(targetDir, { recursive: true })
  const moved = moveEntries(dir, targetDir)
  try { rmdirSync(dir) } catch { /* not empty or already gone */ }
  return moved
}

export function apply(ctx) {
  try { mkdirSync(SESSIONS_DIR, { recursive: true }) } catch (error) { log('mkdir failed: ' + String(error)) }

  const registry = () => ctx.get('workspaceRegistry')

  /** 0.3 builds carry a cwd index (`sessionPaths`) that decides membership; 0.4+ does not. */
  const isLegacyRegistry = (reg) => reg !== undefined && reg.sessionPaths !== undefined && typeof reg.sessionPaths.set === 'function'
  const isRegistryReady = (reg) => reg !== undefined && typeof reg.list === 'function'
    && (isLegacyRegistry(reg) || (reg.environments !== undefined && typeof reg.environments.mainDirectory === 'function'))

  /** Directory backing a Workspace: its default environment's main directory (0.4+) or its record path (0.3). */
  const workspaceDirectory = (reg, workspace) => {
    try {
      if (workspace.defaultEnvironmentId !== undefined && reg.environments !== undefined && typeof reg.environments.mainDirectory === 'function') {
        return reg.environments.mainDirectory(workspace.defaultEnvironmentId)
      }
    } catch { /* fall through to legacy path */ }
    return workspace.path
  }

  /** The hidden chat workspace entity (matched by its directory). */
  const chatWorkspaceOf = (reg) => {
    for (const workspace of reg.list()) {
      if (samePath(workspaceDirectory(reg, workspace), chatDirectory)) return workspace
    }
    return undefined
  }

  /**
   * Re-assert membership/index state for every merged Session.
   *  - 0.4+: membership is the workspace's own record; nothing to re-assert (counted only).
   *  - 0.3: the registry rebuilds its header index (and can re-index a header on
   *    demand), so the cwd-index override is replayed on a slow interval.
   */
  const replayOverrides = (reg) => {
    const merges = readMerges()
    let count = 0
    if (isLegacyRegistry(reg)) {
      for (const [sessionId, workspaceId] of Object.entries(merges)) {
        const workspace = reg.get(workspaceId)
        if (workspace === undefined) continue
        const dir = workspaceDirectory(reg, workspace)
        if (dir === undefined) continue
        reg.sessionPaths.set(sessionId, dir)
        count++
      }
      return count
    }
    for (const [sessionId, workspaceId] of Object.entries(merges)) {
      const workspace = reg.get(workspaceId)
      if (workspace !== undefined && workspace.sessionIds.includes(sessionId)) count++
    }
    return count
  }

  /** Resolve the live Agent for one session (may resume a cold Session). */
  const resolveAgentOf = async (sessionId) => {
    const controller = ctx.get('sessionController')
    const agentsController = controller === undefined ? undefined : controller.agents
    if (agentsController !== undefined && typeof agentsController.resolveAgent === 'function') {
      const result = await agentsController.resolveAgent(sessionId)
      if (result !== null && typeof result === 'object' && result.agent !== undefined) return result.agent
    }
    const agents = ctx.get('agents')
    if (agents !== undefined && typeof agents.get === 'function') return agents.get(sessionId)
    return undefined
  }

  /** Move the Session's effective working directory through the service (validated). */
  const changeWorkingDirectory = async (sessionId, path) => {
    try {
      const agent = await resolveAgentOf(sessionId)
      if (agent === undefined) return false
      await ctx.get('workingDirectory').set(agent, path)
      return true
    } catch (error) {
      log('workingDirectory change failed: ' + String(error))
      return false
    }
  }

  /**
   * Point the Session's working directory at `path` by appending the same
   * `workspace-root/change` event the workingDirectory service writes, but
   * without its user-visible "directory changed" notice. Used when creating a
   * chat session's private folder (the switch is ours, not the user's).
   */
  const appendWorkingDirectory = async (sessionId, path) => {
    try {
      const agent = await resolveAgentOf(sessionId)
      if (agent === undefined) return false
      if (typeof agent.session === 'object' && agent.session !== null && typeof agent.session.append === 'function') {
        agent.session.append('workspace-root/change', { cwd: path })
        return true
      }
      return false
    } catch (error) {
      log('append working directory failed: ' + String(error))
      return false
    }
  }

  // ---- Per-session chat folders -------------------------------------------------
  // Every chat Session (member of the hidden chat workspace) gets
  // `~/.dsh-chat-mode/sessions/<sessionId>/` as its working directory.
  const pendingDir = new Set()
  const ensureChatFolders = () => {
    const reg = registry()
    if (!isRegistryReady(reg)) return
    const chat = chatWorkspaceOf(reg)
    if (chat === undefined) return
    const dirs = readDirs()
    let dirty = false
    for (const sessionId of chat.sessionIds) {
      const key = String(sessionId)
      let record = dirs[key]
      if (record === undefined || typeof record !== 'object') {
        record = { dir: join(SESSIONS_DIR, key), applied: false }
        dirs[key] = record
        dirty = true
      }
      if (record.applied === true) {
        if (!existsSync(record.dir)) { try { mkdirSync(record.dir, { recursive: true }) } catch { /* ignore */ } }
        continue
      }
      if (pendingDir.has(key)) continue
      try { mkdirSync(record.dir, { recursive: true }) } catch { continue }
      pendingDir.add(key)
      void appendWorkingDirectory(key, record.dir).then((ok) => {
        pendingDir.delete(key)
        if (!ok) return
        const latest = readDirs()
        if (latest[key] !== undefined) { latest[key].applied = true; writeDirs(latest) }
        log('chat folder ' + key + ' -> ' + record.dir)
      }).catch(() => { pendingDir.delete(key) })
    }
    if (dirty) writeDirs(dirs)
  }

  // ---- Boot replay: the registry index is rebuilt from headers on every start.
  let attempts = 0
  const boot = () => {
    const reg = registry()
    if (isRegistryReady(reg)) {
      try {
        const chat = chatWorkspaceOf(reg)
        log('boot replay: ' + replayOverrides(reg) + ' (chat ws ' + (chat === undefined ? 'none' : String(chat.id)) + (isLegacyRegistry(reg) ? ', legacy index' : ', account api') + ')')
      } catch (error) { log('boot replay failed: ' + String(error)) }
      try { ensureChatFolders() } catch { /* ignore */ }
      return
    }
    if (attempts++ < 120) setTimeout(boot, 500)
  }
  boot()

  // Re-indexing a header can drop the 0.3 cwd-index override; keep it asserted while alive.
  const timer = setInterval(() => {
    try {
      const reg = registry()
      if (isLegacyRegistry(reg)) replayOverrides(reg)
      ensureChatFolders()
    } catch { /* ignore */ }
  }, 1000)
  ctx.effect(() => () => clearInterval(timer), 'chat-mode: merge override replay timer')

  // ---- HTTP bridge for the Client half (same-origin fetch carries the Peer's credentials).
  const handler = async (req, res) => {
    try {
      if (req.method === 'GET') {
        return send(res, 200, { ok: true, merges: readMerges(), chatWorkspaceId: (() => { const r = registry(); const c = r === undefined ? undefined : chatWorkspaceOf(r); return c === undefined ? null : String(c.id) })() })
      }
      let raw = ''
      for await (const chunk of req) raw += chunk
      let body = {}
      try { body = raw === '' ? {} : JSON.parse(raw) } catch { return send(res, 400, { ok: false, error: 'bad-json' }) }
      const reg = registry()
      if (!isRegistryReady(reg)) return send(res, 503, { ok: false, error: 'registry-not-ready' })
      const chat = chatWorkspaceOf(reg)
      const legacy = isLegacyRegistry(reg)

      if (body.action === 'unmerge') {
        const sessionId = String(body.sessionId ?? '')
        const merges = readMerges()
        const workspaceId = merges[sessionId]
        if (workspaceId === undefined) return send(res, 200, { ok: true })
        const workspace = reg.get(workspaceId)
        if (legacy) {
          if (chat !== undefined) {
            reg.sessionPaths.set(sessionId, chat.path)
            await chat.mutate(record => record.sessionIds.includes(sessionId) ? record : { ...record, sessionIds: [sessionId, ...record.sessionIds] })
          }
          if (workspace !== undefined) await workspace.detachSession(sessionId)
        } else {
          if (chat === undefined) return send(res, 500, { ok: false, error: 'chat-workspace-missing' })
          if (workspace !== undefined) {
            // Attach to the chat workspace first; attachSession rejects an id another
            // workspace still accounts, so the target is detached before attaching.
            await workspace.detachSession(sessionId)
            try {
              await chat.attachSession(sessionId)
            } catch (error) {
              // Restore the merged membership if returning to chat failed.
              try { await workspace.attachSession(sessionId) } catch { /* best effort */ }
              throw error
            }
          }
        }
        delete merges[sessionId]
        writeMerges(merges)
        // Back to its private chat folder (recreated if the merge moved it).
        const dirs = readDirs()
        let record = dirs[sessionId]
        if (record === undefined || typeof record !== 'object') { record = { dir: join(SESSIONS_DIR, sessionId), applied: false }; dirs[sessionId] = record }
        try { mkdirSync(record.dir, { recursive: true }) } catch { /* ignore */ }
        const back = await changeWorkingDirectory(sessionId, record.dir)
        if (back) { record.applied = true; writeDirs(dirs) }
        log('unmerge ' + sessionId + ' (dir ' + back + ')')
        return send(res, 200, { ok: true })
      }

      // merge
      const sessionId = String(body.sessionId ?? '')
      const workspaceId = String(body.workspaceId ?? '')
      const workspace = reg.get(workspaceId)
      if (workspace === undefined) return send(res, 404, { ok: false, error: 'workspace-not-found' })
      if (chat !== undefined && String(chat.id) === workspaceId) return send(res, 400, { ok: false, error: 'chat-workspace' })
      if (sessionId === '') return send(res, 400, { ok: false, error: 'session-required' })
      const targetDir = workspaceDirectory(reg, workspace)
      if (targetDir === undefined || targetDir === '') return send(res, 500, { ok: false, error: 'workspace-directory-missing' })

      if (legacy) {
        // 0.3: membership is decided by the cwd index, not by the record alone.
        reg.sessionPaths.set(sessionId, targetDir)
        await workspace.mutate(record => record.sessionIds.includes(sessionId) ? record : { ...record, sessionIds: [sessionId, ...record.sessionIds] })
        if (chat !== undefined) await chat.detachSession(sessionId)
      } else {
        // 0.4+: public account operations. Detach from the chat workspace first
        // (attachSession refuses an id another workspace still accounts; detach
        // is idempotent), then attach to the target; restore chat when that fails.
        if (chat !== undefined) await chat.detachSession(sessionId)
        try {
          await workspace.attachSession(sessionId)
        } catch (error) {
          if (chat !== undefined) { try { await chat.attachSession(sessionId) } catch { /* best effort */ } }
          log('merge attach failed: ' + String(error && error.message ? error.message : error))
          return send(res, 500, { ok: false, error: String(error && error.message ? error.message : error) })
        }
      }

      // Move the chat folder's files into the workspace directory.
      let movedFiles = 0
      try { movedFiles = moveSessionFiles(sessionId, targetDir) } catch (error) { log('move files failed: ' + String(error)) }

      const merges = readMerges()
      merges[sessionId] = workspaceId
      writeMerges(merges)
      const moved = await changeWorkingDirectory(sessionId, targetDir)
      log('merge ' + sessionId + ' -> ' + workspaceId + ' (dir ' + moved + ', files ' + movedFiles + ')')
      return send(res, 200, { ok: true, workingDirectory: moved, movedFiles })
    } catch (error) {
      log('handler failed: ' + (error && error.stack ? error.stack : error))
      try { send(res, 500, { ok: false, error: String(error && error.message ? error.message : error) }) } catch { /* ignore */ }
    }
  }

  ctx.effect(() => ctx.webServer.register({ kind: 'exact', path: '/x-chat-mode/merge', handler }), 'chat-mode: merge route')
}
