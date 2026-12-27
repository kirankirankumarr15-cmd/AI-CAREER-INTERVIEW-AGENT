import { describe, it, expect } from 'vitest';
import { serializeError } from '@/lib/vault/errors';

describe('serializeError()', () => {
  it('never serializes native Error instances as {}', () => {
    const err = new Error('Connection failed');
    const serialized = serializeError(err);
    expect(JSON.stringify(serialized)).not.toBe('{}');
    expect(serialized.name).toBe('Error');
    expect(serialized.message).toBe('Connection failed');
  });

  it('extracts Supabase PostgrestError fields explicitly', () => {
    const pgErr = {
      code: '42703',
      message: 'column documents.name does not exist',
      details: 'Perhaps you meant file_name',
      hint: 'Run migration',
    };
    const serialized = serializeError(pgErr);
    expect(serialized.code).toBe('42703');
    expect(serialized.message).toBe('column documents.name does not exist');
    expect(serialized.details).toBe('Perhaps you meant file_name');
    expect(serialized.hint).toBe('Run migration');
  });

  it('handles empty objects cleanly without returning {}', () => {
    const serialized = serializeError({});
    expect(serialized.message).toBeTruthy();
    expect(serialized.name).toBeTruthy();
  });
});
