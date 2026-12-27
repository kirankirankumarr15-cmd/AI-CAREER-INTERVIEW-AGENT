import 'server-only';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { getSqliteDb } from '@/lib/db/nodeDb';

export interface LocalVaultDoc {
  id: string;
  user_id: string;
  name: string;
  type: string;
  category: string;
  file_path: string;
  mime_type: string;
  size_bytes: number;
  is_primary: boolean;
  created_at: string;
  updated_at: string;
}

const VAULT_DIR = path.join(process.cwd(), 'data', 'vault-files');

function ensureLocalVaultTable() {
  const db = getSqliteDb();
  db.exec(`
    CREATE TABLE IF NOT EXISTS vault_documents (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'other',
      category TEXT NOT NULL DEFAULT 'other',
      file_path TEXT NOT NULL,
      mime_type TEXT NOT NULL DEFAULT 'application/octet-stream',
      size_bytes INTEGER NOT NULL DEFAULT 0,
      is_primary INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_vault_docs_user ON vault_documents (user_id, created_at DESC);
  `);
}

function rowToDoc(row: Record<string, any>): LocalVaultDoc {
  return {
    id: String(row.id),
    user_id: String(row.user_id),
    name: String(row.name),
    type: String(row.type || 'other'),
    category: String(row.category || row.type || 'other'),
    file_path: String(row.file_path),
    mime_type: String(row.mime_type || 'application/octet-stream'),
    size_bytes: Number(row.size_bytes || 0),
    is_primary: Boolean(row.is_primary),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at || row.created_at),
  };
}

export const localVaultStore = {
  list(userId: string): LocalVaultDoc[] {
    ensureLocalVaultTable();
    const db = getSqliteDb();
    const rows = db
      .prepare('SELECT * FROM vault_documents WHERE user_id = ? ORDER BY created_at DESC')
      .all(userId) as Record<string, any>[];
    return rows.map(rowToDoc);
  },

  getById(id: string, userId: string): LocalVaultDoc | null {
    ensureLocalVaultTable();
    const db = getSqliteDb();
    const row = db
      .prepare('SELECT * FROM vault_documents WHERE id = ? AND user_id = ?')
      .get(id, userId) as Record<string, any> | undefined;
    return row ? rowToDoc(row) : null;
  },

  getPrimaryResume(userId: string): LocalVaultDoc | null {
    ensureLocalVaultTable();
    const db = getSqliteDb();
    const primary = db
      .prepare(
        "SELECT * FROM vault_documents WHERE user_id = ? AND type = 'resume' AND is_primary = 1 ORDER BY created_at DESC LIMIT 1"
      )
      .get(userId) as Record<string, any> | undefined;
    if (primary) return rowToDoc(primary);

    const latest = db
      .prepare(
        "SELECT * FROM vault_documents WHERE user_id = ? AND type = 'resume' ORDER BY created_at DESC LIMIT 1"
      )
      .get(userId) as Record<string, any> | undefined;
    return latest ? rowToDoc(latest) : null;
  },

  saveFileBuffer(relPath: string, buffer: Buffer): string {
    const safeRel = relPath.replace(/\.\./g, '').replace(/^[/\\]+/, '');
    const fullPath = path.join(VAULT_DIR, safeRel);
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    fs.writeFileSync(fullPath, buffer);
    return safeRel.replace(/\\/g, '/');
  },

  readFileBuffer(relPath: string): Buffer | null {
    const safeRel = relPath.replace(/\.\./g, '').replace(/^[/\\]+/, '');
    const fullPath = path.join(VAULT_DIR, safeRel);
    if (!fs.existsSync(fullPath)) return null;
    return fs.readFileSync(fullPath);
  },

  removeFile(relPath: string): void {
    const safeRel = relPath.replace(/\.\./g, '').replace(/^[/\\]+/, '');
    const fullPath = path.join(VAULT_DIR, safeRel);
    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
    }
  },

  insert(params: {
    userId: string;
    name: string;
    type: string;
    category: string;
    filePath: string;
    mimeType: string;
    sizeBytes: number;
  }): LocalVaultDoc {
    ensureLocalVaultTable();
    const db = getSqliteDb();
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO vault_documents (id, user_id, name, type, category, file_path, mime_type, size_bytes, is_primary, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
    ).run(id, params.userId, params.name, params.type, params.category, params.filePath, params.mimeType, params.sizeBytes, now, now);

    return {
      id,
      user_id: params.userId,
      name: params.name,
      type: params.type,
      category: params.category,
      file_path: params.filePath,
      mime_type: params.mimeType,
      size_bytes: params.sizeBytes,
      is_primary: false,
      created_at: now,
      updated_at: now,
    };
  },

  update(params: {
    id: string;
    userId: string;
    name?: string;
    filePath?: string;
    mimeType?: string;
    sizeBytes?: number;
    isPrimary?: boolean;
  }): LocalVaultDoc | null {
    ensureLocalVaultTable();
    const db = getSqliteDb();
    const existing = this.getById(params.id, params.userId);
    if (!existing) return null;

    if (params.isPrimary === true) {
      db.prepare("UPDATE vault_documents SET is_primary = 0 WHERE user_id = ? AND type = ?").run(
        params.userId,
        existing.type
      );
    }

    const now = new Date().toISOString();
    db.prepare(
      `UPDATE vault_documents
       SET name = ?, file_path = ?, mime_type = ?, size_bytes = ?, is_primary = ?, updated_at = ?
       WHERE id = ? AND user_id = ?`
    ).run(
      params.name ?? existing.name,
      params.filePath ?? existing.file_path,
      params.mimeType ?? existing.mime_type,
      params.sizeBytes ?? existing.size_bytes,
      params.isPrimary !== undefined ? (params.isPrimary ? 1 : 0) : existing.is_primary ? 1 : 0,
      now,
      params.id,
      params.userId
    );

    return this.getById(params.id, params.userId);
  },

  delete(id: string, userId: string): LocalVaultDoc | null {
    ensureLocalVaultTable();
    const existing = this.getById(id, userId);
    if (!existing) return null;
    const db = getSqliteDb();
    db.prepare('DELETE FROM vault_documents WHERE id = ? AND user_id = ?').run(id, userId);
    this.removeFile(existing.file_path);
    return existing;
  },
};
