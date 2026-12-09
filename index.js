/**
 * Host half of the Chat-mode bundle.
 *
 * The capability lives on the Client (sidebar split + 工作/聊天 switch). This
 * row exists so the bundle's Client half is loaded, and it prepares the private
 * directory backing the hidden 「聊天」 workspace: DSH's native composer only
 * enables for a workspace, and the Client cannot reliably create a directory
 * through the picker service.
 */
import { mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

/** Private chat workspace directory. */
export const chatDirectory = join(homedir(), '.dsh-chat-mode')

export function apply() {
  try {
    mkdirSync(chatDirectory, { recursive: true })
  } catch (error) {
    console.error('[dsh-chat-mode] could not create the chat directory:', error)
  }
}
